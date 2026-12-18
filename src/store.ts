import { create } from "zustand";
import { elektroSymbolFuerName } from "./symbolLibrary";
import { applyRoomStacking, restackRoom as restackRoomOrder, roomZIndexes, type RoomStackMove } from "./roomStacking";
import {
  createVerteilerPage,
  elementAendern,
  elementEntfernen,
  elementeHinzufuegen,
  elementDuplizieren,
  elementVerschieben,
  kennzeichenFestschreiben,
  layoutBereinigen,
  notizHinzufuegen,
  type NeuesElement,
} from "./verteiler/model";
import {
  applyNodeChanges,
  applyEdgeChanges,
  reconnectEdge,
  type OnNodesChange,
  type OnEdgesChange,
  type OnConnect,
  type Connection,
  type Edge,
} from "@xyflow/react";
import type {
  DeviceNode,
  DeviceData,
  SchematicNode,
  ConnectionEdge,
  ConnectionData,
  DeviceTemplate,
  OwnedGearItem,
  Port,
  SchematicFile,
  SchematicPage,
  RackElevationPage,
  PrintSheetPage,
  PrintViewport,
  RackData,
  RackDevicePlacement,
  RackAccessory,
  TitleBlock,
  TitleBlockLayout,
  TemplatePreset,
  InstalledSlot,
  SlotDefinition,
  CustomTemplateGroup,
  CustomTemplateMeta,
  BundleMeta,
  PatchHop,
  PatchSegmentOverride,
  PatchPanelViewPage,
  FloorplanPage,
  VerteilerPage,
  VerteilerElement,
  VerteilerLayoutOverrides,
  VerteilerNotiz,
  FloorplanUnderlay,
  FloorplanSymbol,
  FloorplanSymbolGroup,
  FloorplanLegendBox,
  FloorplanDrawingBlock,
  FloorplanNote,
  FloorplanMask,
  FloorplanCoverage,
  FloorplanProjection,
  FloorplanWall,
  FloorplanStructure,
  FloorplanCable,
  FloorplanTrasse,
  FloorplanRoom,
  KabelEinstellungen,
  FloorplanDimension,
  FloorplanHeatmap,
  FloorplanSplMap,
  FloorplanListeningArea,
  FloorplanSplProbe,
  FloorplanSimulation,
  WallMaterial,
  WallMaterialSpec,
  CompanyProfile,
  FloorplanKind,
  FloorplanLine,
  AmpChannelSetting,
} from "./types";
import type { ReactFlowInstance } from "@xyflow/react";
import type { SignalType, ConnectorType, ScrollConfig, LineStyle, LabelCaseMode, DistanceSettings, PanMode, StubLabelPageMode, DefaultConnectionType, ProjectStatus, NetzwerkEinstellungen, NetzwerkVlan } from "./types";
import { leeresNetzwerk, netzwerkAktiv, standardVlansErgaenzen, vlanAendern, vlanAusProfil, vlanNummernAbgleichen, vorbelegen } from "./netzwerk";
import { switchPortsAbleiten } from "./switchPorts";
import { mitStand, netzwerkExport, ohneExport } from "./netzExport";
import type { SwitchGeraetConfig, SwitchPortConfig } from "./types";
import { defaultStubPlacement, healStubPortAlignment, nearestStubHandleSide, reconcileStubPairs, stubTagEndOf, STUB_H_EST, STUB_W_EST } from "./stubPlacement";
import { estimateDeviceHeight, getPortAbsolutePositions, parentOffsetFromMap, settleTagsAfterMove, tagHostId } from "./snapUtils";
import { stampNewDevice } from "./deviceWidth";
import { reanchorWidthChanges } from "./deviceWidthRefit";
import { transformLabel } from "./labelCaseUtils";
import { findFreeAdapterSlot, ADAPTER_GAP, DEVICE_W_EST } from "./adapterPlacement";
import { adapterLegs, resolveHiddenAdapterIds, syncHiddenAdapterStyles } from "./adapterVisibility";
import { findPortByHandle, strippedHandleId } from "./portHandles";
import { textStubSideForPort, textStubBoxPosition } from "./textStub";
import { DEFAULT_SCROLL_CONFIG, DEFAULT_LABEL_CASE, DEFAULT_DISTANCE_SETTINGS, DEFAULT_KABEL_EINSTELLUNGEN, DEFAULT_PAN_MODE, DEFAULT_STUB_LABEL_SHOW_ARROW, DEFAULT_STUB_LABEL_SHOW_PORT, DEFAULT_STUB_LABEL_SHOW_ROOM, DEFAULT_STUB_LABEL_PAGE_MODE, DEFAULT_STUB_LABEL_MODE, DEFAULT_CONNECTION_TYPE, DEFAULT_HEADER_COLOR, portSide } from "./types";
import {
  DEFAULT_FLOORPLAN_SCALE,
  DEFAULT_HEATMAP,
  DEFAULT_SPL_MAP,
  DEFAULT_FLOORPLAN_SYMBOL_SIZE_MM,
  DEFAULT_FLOORPLAN_LABEL_SIZE_MM,
  DEFAULT_FLOORPLAN_NOTE_FONT_MM,
  DEFAULT_FLOORPLAN_NOTE_WIDTH_MM,
} from "./types";
import {
  loadAppDefaultHeaderColor,
  normalizeHeaderColor,
  resolveDeviceHeaderColor,
  saveAppDefaultHeaderColor,
} from "./deviceHeaderColor";
import {
  loadAppDefaultStubLabelMode,
  normalizeStubLabelMode,
  resolveDefaultStubLabelMode,
  saveAppDefaultStubLabelMode,
} from "./stubLabelModeDefault";
import { pairKey } from "./roomDistance";
import { t } from "./i18n";
import {
  FLOORPLAN_GROUP_COLORS,
  applyKindPreset,
  effectiveLabelTemplate,
  formatSymbolLabel,
  nextSeqInLine,
  renumberLine,
  calibratedScale,
  computeCalibration,
  createDefaultDrawingBlock,
  createDefaultLegend,
  nextSymbolLabel,
  renumberGroup,
  rescaleUnderlayForScale,
  sheetSizeMm,
  underlayAtPlottedSize,
  underlayMmPerPx,
} from "./floorplan";
import type { Orientation } from "./printConfig";
import { computeAlignment, resolveAlignmentOverlaps, type AlignOperation } from "./alignUtils";
import { CURRENT_SCHEMA_VERSION, STUB_LABEL_Z_INDEX, migrateSchematic } from "./migrations";
import { collectUnderlaySources, pruneUnderlaySources, restoreUnderlaySources } from "./underlaySource";
import { healStaleWaypoints } from "./waypointHealing";
import { newBundleId, gcBundles, reconcileBundleJunctions, bundleJunctionsFor, splitMemberWaypoints } from "./bundles";
import { computeBundleTrunk, type BundleEndpoint } from "./routing/bundleRoute";
import { buildHandleSnapshot } from "./routing/handleSnapshot";
import { requestRoutes, setRoutingResultHandler, cancelRouting as cancelRoutingClient, type RoutingResult } from "./routing/routingClient";
import { reconcileWaypointNodes, syncEdgesFromWaypointNodes, spliceWaypointsForRemovedNodes } from "./waypointSync";
import { computeHandleInsertion } from "./edgeHandles";
import { orthogonalize, extractSegments, segmentsCross, type RoutedEdge, type CrossingPoint } from "./edgeRouter";
import { simplifyWaypoints, waypointsToSvgPath, waypointsToSvgPathWithHops } from "./pathfinding";
import { areConnectorsCompatible, needsAdapter, findAdaptersForConnectorBridge, findAdaptersForSignalBridge, resolveSignalBridgePorts, resolveConnectorBridgePorts, NETWORK_SIGNAL_TYPES, BARE_WIRE_CONNECTORS, areSignalsCompatibleViaConnector, areSignalPairsCompatible, effectiveSignalType, migrateLegacyConnectorTypes } from "./connectorTypes";
import { connectorLabel, registerTypes, signalCssColor, signalLabel } from "./typeRegistry";
import { normalizeTypeDefs, type CustomTypeDefs, type CustomTypeKind } from "./customTypes/model";
import { embeddedTypesFor, libraryTypesFor } from "./documentTypes";
import { importUserTypes } from "./userTypes";
import type { DeviceSlotSnapshot } from "./deviceEditorHistory";
import { inferRackHeightU, inferRackForm, shelfFootprintMm, shelfInnerWidthMm } from "./rackUtils";
import { mergeCustomTemplates } from "./templateExport";
import { mergeCentralLibrary, type CentralEntry, type LibraryMeta } from "./centralLibraryMerge";
import { DEVICE_TEMPLATES } from "./deviceLibrary";
import { createDefaultLayout } from "./titleBlockLayout";
import { sanitizeNoteHtml } from "./sanitizeHtml";
import { getTemplateById } from "./templateApi";
import { bridgePartnerPortId, compareLineNo, isSpeakerDevice, liftLineSettings, lineForDevice, planLines, resolveLine, syncLinesFromSchematic, wiringSignature, type LoadSpecLookup } from "./speakerLines";
import { acousticsBrandOf, speakerAcousticsFor } from "./speakerAcousticsData";
import { namedLikeSpeaker, type SpeakerResolver } from "./speakerPlacement";
import { stromkreisAusAuswahl, type StromkreisVorlage } from "./verteiler/verbraucher";
import { alleSteigepunkte, geschossAusName, naechsterName, steigepunktOrte } from "./steigepunkte";
import { naechsteRaumId, raumAn, raumTitel } from "./raeume";
import { arrangementPatches, captureArrangement, isSimulationPage, newSimulationPage, simulationPagesOf, simulationSource, simulationSymbolPatch, symbolHomePageId } from "./simulationPlan";
import { applySlotOverride, dropBakedCardPorts, splitSlotOverrides } from "./slotDefinitions";
import { DEFAULT_BRIDGE_PORT } from "./mcp/protocol";
import { syncDeviceWithTemplate, type SyncResult } from "./templateSync";
import { chooseNewHandleSuffix, type SwapPlan, type NewPortRef } from "./deviceSwap";
import { getSignalColorOverrides, applySignalColors, loadSignalColors, saveSignalColors } from "./signalColors";
import { computeCableSchedule } from "./cableSchedule";
import { getPanelOccupancy, isPortAvailable } from "./patchCircuits";
import { exclusiveConflictMessage, newExclusiveConflicts } from "./exclusivePorts";
import { autoFillSheetForRack } from "./printSheetAutoFill";
import { allocateEdgeId, maxEdgeCounterFromIds, newLinkedConnectionId, uniquifyEdgeIds } from "./idUtils";

/** Fix UTF-8 → Windows-1252 double-encoding in string values (e.g. → becomes â†').
 *  Applied on import so old/corrupted saves display correctly. */
function repairMojibake(obj: unknown): unknown {
  if (typeof obj === "string") {
    return obj
      .replace(/\u00e2\u2020\u2019/g, "\u2192")  // â†' → →
      .replace(/\u00e2\u2020\u2018/g, "\u2191")  // â†' → ↑
      .replace(/\u00e2\u2020\u201c/g, "\u2193")  // â†" → ↓
      .replace(/\u00e2\u2020\u201d/g, "\u2194");  // â†" → ↔
  }
  if (Array.isArray(obj)) return obj.map(repairMojibake);
  if (obj && typeof obj === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) out[k] = repairMojibake(v);
    return out;
  }
  return obj;
}

/** Resolve the rendered stroke color for a connection. Direct-attach always wins as gray;
 *  otherwise per-connection `color` override beats the signal color (`signalCssColor`). */
function resolveEdgeStroke(data: ConnectionData | undefined): string {
  if (!data) return signalCssColor("custom");
  if (data.directAttach) return "#9ca3af";
  if (data.color) return data.color;
  return signalCssColor(data.signalType ?? "custom");
}

const STORAGE_KEY = "easyschematic-autosave";
/** This tab's own copy of the autosave, in sessionStorage. localStorage is one key for every
 *  tab, so the tab that saved last owned it and a reload of another tab — the silent reload
 *  after an update — came back with that tab's drawing, Odoo link included (reported
 *  01.12.2026: Arnolds Hof became Thoss). sessionStorage survives a reload of the same tab
 *  and belongs to no other; a new tab still starts from the shared, last saved state. */
const TAB_STORAGE_KEY = "easyschematic-autosave-tab";

/** This tab's sessionStorage, or null where there is none (tests, locked-down browsers). */
function tabStorage(): Storage | null {
  try {
    return typeof sessionStorage !== "undefined" && sessionStorage ? sessionStorage : null;
  } catch {
    return null;
  }
}
const TEMPLATES_KEY = "easyschematic-custom-templates";
const TEMPLATE_META_KEY = "easyschematic-custom-template-meta";
/** Which own devices come from the central library in Odoo, at which version (SPEC-odoo-device-library). */
const LIBRARY_META_KEY = "face-central-library-meta";

/**
 * A change to the own devices, as the central library in Odoo needs to hear of it
 * (SPEC-odoo-device-library.md). The store applies every change at once and stays synchronous
 * for its six callers; centralLibrary.ts registers itself here and writes to Odoo. `undo` puts
 * back exactly this one device, leaving whatever else changed in the meantime.
 */
export type TemplateChange =
  | { kind: "add"; template: DeviceTemplate }
  | { kind: "update"; key: string; template: DeviceTemplate; undo: () => void }
  | { kind: "remove"; key: string; template: DeviceTemplate; undo: () => void }
  | { kind: "import"; templates: DeviceTemplate[] };

let templateSink: ((change: TemplateChange) => void) | null = null;

/** centralLibrary.ts registers here; the store must not import it (it imports the store). */
export function setTemplateSink(sink: ((change: TemplateChange) => void) | null): void {
  templateSink = sink;
}
const CATEGORY_ORDER_KEY = "easyschematic-category-order";
const MINIMAP_PREF_KEY = "easyschematic-show-minimap";
const COMPANY_PROFILE_KEY = "easyschematic-company-profile";

/**
 * The planning company the build ships with, from `VITE_COMPANY_*`. The FACE image carries
 * FACE's own details so a new workstation prints a correct footer without anyone typing it;
 * the public build ships none. Address lines are separated by `|`.
 *
 * This is only the starting point: the moment someone saves the form under Preferences →
 * Company, their version is stored and wins from then on — exactly like the language.
 */
function buildCompanyProfile(): CompanyProfile {
  const env = import.meta.env ?? {};
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const name = str(env.VITE_COMPANY_NAME);
  const addressLines = str(env.VITE_COMPANY_ADDRESS).split("|").map((l) => l.trim()).filter(Boolean);
  const profile: CompanyProfile = { name, addressLines };
  const phone = str(env.VITE_COMPANY_PHONE);
  const email = str(env.VITE_COMPANY_EMAIL);
  const web = str(env.VITE_COMPANY_WEB);
  if (phone) profile.phone = phone;
  if (email) profile.email = email;
  if (web) profile.web = web;
  return profile;
}

/** The planning company's identity is an editor setting: read it once at startup and
 *  whenever a project without its own snapshot is loaded. Nothing stored means a fresh
 *  browser, which starts from what the build ships. */
function loadCompanyProfile(): CompanyProfile {
  try {
    const raw = localStorage.getItem(COMPANY_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CompanyProfile>;
      return { name: parsed.name ?? "", addressLines: Array.isArray(parsed.addressLines) ? parsed.addressLines : [], phone: parsed.phone, email: parsed.email, web: parsed.web, logo: parsed.logo };
    }
  } catch { /* ignore */ }
  return buildCompanyProfile();
}

/** The logo the build ships, fetched once into a data URL so jsPDF can embed it. Kept apart
 *  from buildCompanyProfile because it needs the network and that one must stay synchronous. */
export async function loadBuildCompanyLogo(): Promise<string | undefined> {
  const src = typeof import.meta.env?.VITE_COMPANY_LOGO === "string" ? import.meta.env.VITE_COMPANY_LOGO.trim() : "";
  if (!src) return undefined;
  try {
    const res = await fetch(src);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
}

function hasProfileContent(p: CompanyProfile): boolean {
  return Boolean(p.name.trim() || p.addressLines.some((l) => l.trim()) || p.logo || p.phone || p.email || p.web);
}
const MCP_ENABLED_KEY = "easyschematic-mcp-enabled";
const MCP_TOKEN_KEY = "easyschematic-mcp-token";
const MCP_PORT_KEY = "easyschematic-mcp-port";
const MCP_MODE_KEY = "easyschematic-mcp-mode";
/** FACE: the Odoo-connector switch, separate from the local one — an old local switch must
 *  not turn the Odoo way on by itself. */
const MCP_RELAY_ENABLED_KEY = "easyschematic-mcp-odoo-enabled";

export type McpBridgeMode = "odoo" | "local";

/** FACE: which way Claude reaches this tab when nothing was chosen yet. The FACE build defaults
 *  to the Odoo connector — but someone who already paired the local server keeps that. */
export function defaultMcpMode(faceBackend: boolean, token: string): McpBridgeMode {
  return faceBackend && !token ? "odoo" : "local";
}

/** Minimap visibility is an editor preference (not document data), persisted to
 *  localStorage and shared across schematics/sessions. Default visible. (#210) */
function loadShowMinimap(): boolean {
  try {
    return localStorage.getItem(MINIMAP_PREF_KEY) !== "0";
  } catch {
    return true;
  }
}

/** MCP bridge (Beta) editor preferences — persisted to localStorage, not the
 *  schematic file. Off by default; the bridge only connects once enabled. */
function loadMcpEnabled(): boolean {
  try {
    return localStorage.getItem(MCP_ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}
function loadMcpToken(): string {
  try {
    return localStorage.getItem(MCP_TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}
function loadMcpRelayEnabled(): boolean {
  try {
    return localStorage.getItem(MCP_RELAY_ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}
function loadMcpMode(): McpBridgeMode {
  try {
    const raw = localStorage.getItem(MCP_MODE_KEY);
    if (raw === "odoo" || raw === "local") return raw;
  } catch {
    /* fall through */
  }
  return defaultMcpMode(FACE_BACKEND, loadMcpToken());
}
function loadMcpPort(): number {
  try {
    const raw = Number(localStorage.getItem(MCP_PORT_KEY));
    return Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_BRIDGE_PORT;
  } catch {
    return DEFAULT_BRIDGE_PORT;
  }
}

export const CATEGORY_ORDER_DEFAULT: string[] = [
  "Sources",
  "Peripherals",
  "Switching",
  "Processing",
  "Distribution",
  "Displays",
  "Projection",
  "Recording",
  "Mixing Consoles",
  "Powered Mixers",
  "Audio",
  "Audio I/O",
  "Microphones",
  "Speakers",
  "Amplifiers",
  "Networking",
  "Codecs",
  "KVM / Extenders",
  "Wireless",
  "LED Video",
  "Media Servers",
  "Lighting",
  "Control",
  "Audio Expansion",
  "Expansion Cards",
  "Storage",
  "Storage Media",
  "Infrastructure",
  "Intercom",
  "Monitoring",
  "Cloud Services",
  "Cable Accessories",
];

/** Migrate legacy scrollBehavior to ScrollConfig, or use provided scrollConfig */
function resolveScrollConfig(data: { scrollBehavior?: string; scrollConfig?: Partial<ScrollConfig> }): ScrollConfig {
  if (data.scrollConfig) return { ...DEFAULT_SCROLL_CONFIG, ...data.scrollConfig };
  if (data.scrollBehavior === "pan") return { ...DEFAULT_SCROLL_CONFIG, scroll: "pan-y", shiftScroll: "pan-x", ctrlScroll: "zoom" };
  return { ...DEFAULT_SCROLL_CONFIG };
}

/** True if the scroll config matches the default (omit from JSON when saving) */
function isDefaultScrollConfig(c: ScrollConfig): boolean {
  return c.scroll === DEFAULT_SCROLL_CONFIG.scroll
    && c.shiftScroll === DEFAULT_SCROLL_CONFIG.shiftScroll
    && c.ctrlScroll === DEFAULT_SCROLL_CONFIG.ctrlScroll
    && c.zoomSpeed === DEFAULT_SCROLL_CONFIG.zoomSpeed
    && c.panSpeed === DEFAULT_SCROLL_CONFIG.panSpeed
    && c.trackpadEnabled === DEFAULT_SCROLL_CONFIG.trackpadEnabled;
}

/** Coerce a persisted labelCase value to a known mode. Anything unrecognized falls back to default. */
function resolveLabelCase(v: unknown): LabelCaseMode {
  return v === "uppercase" || v === "lowercase" || v === "capitalize" || v === "as-typed"
    ? v
    : DEFAULT_LABEL_CASE;
}

/** Guard: don't persist empty state before initial load completes */
let hydrated = false;

// Re-exported from gridConstants so existing `import { GRID_SIZE } from "./store"`
// call sites keep working. Utility modules that the store also depends on (e.g.
// snapUtils) must import directly from "./gridConstants" — pulling it through
// the store causes a TDZ error on first load because of the cycle.
export { GRID_SIZE } from "./gridConstants";
import { GRID_SIZE } from "./gridConstants";
import { FACE_BACKEND } from "./faceBackend";

/** Snap all node positions to the grid. Mutates the array in place.
 *  Stub labels are skipped — they store sub-grid Y to center the box on a
 *  port row (box height ≈13–14px, half of which would round away). Snapping
 *  them shifted the label down a few px on every load. */
/** Conservatively drop manual waypoints stranded by device/room moves in a loaded
 *  file (they detour the edge or route it through a device). Silent — logs a
 *  support-triage line if anything healed, mirroring the [waypoint-orphan] probe. */
/** Member-endpoint Y resolver for bundle junction placement: the live routed waypoints'
 *  first/last points are the exact pins. Returns null per end when the edge isn't routed
 *  (reconcile falls back to device-box centerY). */
function routedEndpointY(routedEdges: Record<string, RoutedEdge>) {
  return (edge: ConnectionEdge, end: "source" | "target"): number | null => {
    const wps = routedEdges[edge.id]?.waypoints;
    if (!wps || wps.length < 2) return null;
    return end === "source" ? wps[0].y : wps[wps.length - 1].y;
  };
}

function applyWaypointHeal(nodes: SchematicNode[], edges: ConnectionEdge[]): ConnectionEdge[] {
  const { edges: healedEdges, healed } = healStaleWaypoints(nodes, edges);
  if (healed.length > 0) {
    console.info("[waypoint-heal]", healed.length, "connection(s) re-routed (stale manual waypoints)");
  }
  return healedEdges;
}

/** A corrupt save (hand-merged Dropbox conflict) can carry a cyclic parentId
 *  chain. The store's own walks are cycle-guarded, but React Flow's parent
 *  resolution and the edge router are not — detach the node that closes each
 *  cycle so the schematic can actually render (#322). */
function breakParentCycles(nodes: SchematicNode[]): SchematicNode[] {
  const byId = new Map<string, SchematicNode>();
  for (const n of nodes) byId.set(n.id, n);
  for (const n of nodes) {
    const seen = new Set<string>();
    let cur: SchematicNode | undefined = n;
    while (cur?.parentId) {
      if (seen.has(cur.id)) {
        cur.parentId = undefined;
        break;
      }
      seen.add(cur.id);
      cur = byId.get(cur.parentId);
    }
  }
  return nodes;
}

function snapNodesToGrid(nodes: SchematicNode[]): SchematicNode[] {
  for (const n of nodes) {
    // Stub labels are healed against their REAL partner port at routing time
    // (healStubPortAlignment in recomputeRoutes) — DOM-measured ports can sit a few px
    // off the model grid, so snapping the stub to the abstract grid here would BREAK
    // colinearity with such ports (kink at the label). Leave their stored Y alone.
    // Text stubs (#196) store the same sub-grid, port-centred Y for the same reason.
    if (n.type === "stub-label" || n.type === "text-stub") continue;
    // Rounding RELATIVE coords is safe here even for parented nodes: this pass
    // snaps every ancestor room too, so each ancestor origin lands on a grid
    // multiple and the child's absolute position comes out grid-aligned. Room
    // origins only go off-grid through LATER geometry edits (edge-aligned
    // resizes) — snapRoomChildrenToGrid re-snaps children in absolute space
    // when that happens (#322).
    n.position.x = Math.round(n.position.x / GRID_SIZE) * GRID_SIZE;
    n.position.y = Math.round(n.position.y / GRID_SIZE) * GRID_SIZE;
  }
  return nodes;
}

/** Apply interaction flags on rooms based on lock state. Mutates in place.
 *  Ensures flags are always consistent, even for old save files that may
 *  be missing className/selectable/draggable. */
function applyRoomLockState(nodes: SchematicNode[]): void {
  for (const n of nodes) {
    if (n.type === "room") {
      const locked = (n.data as import("./types").RoomData).locked;
      if (locked) {
        n.draggable = false;
        n.selectable = false;
        n.className = "locked";
      } else {
        n.draggable = undefined;
        n.selectable = true;
        n.className = undefined;
      }
    }
  }
}

export interface Toast {
  id: string;
  message: string;
  type: "error" | "success" | "info";
}

interface Clipboard {
  nodes: SchematicNode[];
  edges: ConnectionEdge[];
  /** Meta of every bundle a copied connection belongs to, keyed by the ORIGINAL bundle id.
   *  Its trunk override advances with each paste, like the connections' waypoints. */
  bundles: Record<string, BundleMeta>;
  /** Height of the copied selection's bounding box, used for paste offset */
  boundsHeight: number;
}

/** A connection that a port edit left invalid, awaiting a user decision (#306). */
export interface PortEditConflict {
  edgeId: string;
  source: string;
  target: string;
  sourceHandle: string | null;
  targetHandle: string | null;
  sourcePort: Port;
  targetPort: Port;
  /** Effective connector each end of this cable actually plugs into — a passthrough
   *  port's front/rear face connector, a plain port's connectorType. */
  sourceConnector?: ConnectorType;
  targetConnector?: ConnectorType;
  /** Effective signal at each end (resolves inherited passthrough signals). */
  sourceSignal: SignalType;
  targetSignal: SignalType;
  /** "incompatible" covers failures no adapter can bridge — a direction flip,
   *  a revoked multi-connect, a multicore toggle on one end. */
  reason: "signal-mismatch" | "connector-mismatch" | "incompatible";
  /** Set when an attempted adapter insertion could not bridge this cable, so the
   *  dialog can say so and offer the remaining resolutions. */
  adapterFailed?: boolean;
}

/**
 * What a re-route drag did to the connection it grabbed. "stub-label-end" means the drag
 * was holding a stub tag rather than a real connection end: the tag is not a port, so
 * nothing was changed and no undo step was pushed (#318). Both device ends of a stubbed
 * connection are true ends and behave like any other — dropped on a port they re-route,
 * dropped in empty space they disconnect.
 */
export type ReconnectOutcome = "reconnected" | "deleted" | "stub-label-end" | "none";

/** FACE: which Odoo drawing the open content is (SPEC-odoo-drawings.md). */
export interface OdooDrawingRef {
  drawingId: number;
  /** The record it hangs on: a project — or a quote, when `model` says so (SPEC-netzwerk-vlan.md H). */
  projectId: number;
  model?: "sale.order";
  projectName: string;
  name: string;
  /** Odoo's write_date when this content was opened or last saved — the stale-save check. */
  baseWriteDate: string;
}

function parseOdooDrawingRef(value: unknown): OdooDrawingRef | null {
  const v = value as Partial<OdooDrawingRef> | null | undefined;
  return v && typeof v.drawingId === "number" && typeof v.projectId === "number" && typeof v.baseWriteDate === "string"
    ? {
      drawingId: v.drawingId, projectId: v.projectId, projectName: String(v.projectName ?? ""), name: String(v.name ?? ""), baseWriteDate: v.baseWriteDate,
      ...(v.model === "sale.order" ? { model: v.model } : {}),
    }
    : null;
}

interface SchematicState {
  nodes: SchematicNode[];
  edges: ConnectionEdge[];
  schematicName: string;
  /** Bumped when a new schematic is wholesale-loaded (import, share link, demo, autosave hydrate). Canvas refits its viewport when this changes. */
  loadSeq: number;
  editingNodeId: string | null;
  creatingNodeId: string | null;
  customTemplates: DeviceTemplate[];
  ownedGear: OwnedGearItem[];
  showOwnedGearPane: boolean;
  libraryActiveTab: "devices" | "owned";

  // React Flow handlers
  onNodesChange: OnNodesChange<SchematicNode>;
  onEdgesChange: OnEdgesChange<ConnectionEdge>;
  onConnect: OnConnect;

  // Actions
  addDevice: (template: DeviceTemplate, position: { x: number; y: number }) => void;
  /** removedStubLinks counts whole stubbed connections (both halves + both labels)
   *  cascaded away because only one half was selected; removedHiddenAdapters (present
   *  only when non-zero) counts hidden inline adapters deleted with their run (#426) —
   *  callers that need to report a cascade (the MCP bridge) can use them; UI callers
   *  ignore them. */
  removeSelected: () => { removedStubLinks: number; removedHiddenAdapters?: number };
  deleteNode: (nodeId: string) => void;
  deleteNodeAndChildren: (nodeId: string) => void;
  /** Reposition a single node within its current parent (one undo step). Does not
   *  reparent — used by the MCP bridge's move_device tool. */
  moveDevice: (nodeId: string, position: { x: number; y: number }) => void;
  /** Remove a single connection by id via the standard removeSelected path (so bundle
   *  GC, junction + waypoint reconciliation all run). Used by the bridge's
   *  delete_connection tool. */
  deleteConnection: (connectionId: string) => { removedStubLinks: number; removedHiddenAdapters?: number };
  /** Re-route one end of a connection onto a port the user dropped it on. Keeps the
   *  connection id — cable IDs, path handles and patch hops are all keyed by it. One
   *  undo step; a refused drop pushes none. */
  reconnectConnectionEnd: (oldEdge: Edge, newConnection: Connection) => ReconnectOutcome;
  /** A re-route drag released over empty space: disconnect the end being held, which
   *  deletes the connection. `draggedEndNodeId` is the node that end sits on. One undo
   *  step; a refused drop pushes none. */
  disconnectConnectionEnd: (edgeId: string, draggedEndNodeId: string | null) => ReconnectOutcome;
  copySelected: () => void;
  /** Pastes below the copied selection, or — given a point on the canvas — with its top-left
   *  corner there (right-click on the empty canvas). */
  pasteClipboard: (at?: { x: number; y: number }) => void;
  /** Whether there is anything to paste. */
  hasClipboard: () => boolean;
  alignSelectedNodes: (op: AlignOperation) => void;
  isValidConnection: (connection: Connection) => boolean;
  /** Why isValidConnection refuses this connection, or null when it doesn't (#439). */
  explainConnectionRefusal: (connection: Connection) => ConnectionRefusal | null;
  /** onConnect for a release the user aimed at a port. When the store refuses it
   *  outright (no connection, no adapter, no dialog), a toast says why (#439).
   *  `rerouting` words it for a re-route drag, which goes on to act on the original
   *  connection itself, so the toast must not read as "nothing changed". */
  connectOrExplain: (connection: Connection, opts?: { rerouting?: boolean }) => void;
  updateDeviceLabel: (nodeId: string, label: string) => void;
  batchUpdateDeviceLabels: (changes: { nodeId: string; label: string }[]) => void;
  updateDeviceShortName: (nodeId: string, shortName: string) => void;
  batchUpdateDeviceShortNames: (changes: { nodeId: string; shortName: string }[]) => void;
  updateDevice: (nodeId: string, data: DeviceData) => void;
  /** Merge a partial into device data — no renumbering, no port revalidation (for spreadsheet edits). */
  patchDeviceData: (nodeId: string, patch: Partial<DeviceData>) => void;
  /** Patch many devices in one undo step (bulk property edit of a multi-selection).
   *  Keys set to `undefined` are deleted. Runs auto-numbering, so patches may set
   *  `baseLabel` to number a group. Never touches `ports`. */
  batchPatchDeviceData: (changes: { nodeId: string; patch: Partial<DeviceData> }[]) => void;
  /** Turn fit-width-to-labels mode on/off for several devices in one undo step (#418). */
  setDevicesFitWidth: (nodeIds: string[], fit: boolean) => void;
  /** Merge two paired ports into a single passthrough port and re-anchor their edges atomically. */
  convertPortsToPassthrough: (nodeId: string, inputPortId: string, outputPortId: string, newPort: import("./types").Port) => void;
  /** Merge every input/output port pair on a device into passthrough ports in one atomic undo step. */
  convertAllPairsToPassthrough: (
    nodeId: string,
    conversions: Array<{ inputPortId: string; outputPortId: string; newPort: import("./types").Port }>,
  ) => void;
  /** Reconcile a placed device against the latest version of its source template. */
  syncDeviceFromTemplate: (nodeId: string) => SyncResult | null;
  /**
   * Propagate an updated (or forked) template definition to every placed device on the
   * current schematic that references `sourceTemplateId`, reconciling each instance's ports
   * against `newTemplate` while preserving connections. Instances are re-pointed to
   * `newTemplate.id` (needed when forking a built-in device into a user template). Skips
   * `excludeNodeId` (the device being edited, which the editor saves itself). Runs as a
   * single undo step. Returns how many instances were updated. (#127)
   */
  propagateTemplateToInstances: (
    sourceTemplateId: string,
    newTemplate: DeviceTemplate,
    excludeNodeId?: string,
  ) => { updated: number };
  /** Replace a device in place with a different template, remapping connections per the plan. */
  swapDevice: (nodeId: string, plan: SwapPlan) => void;
  /** UI state: when set, the Swap Device dialog is open targeting this node. */
  deviceSwapTarget: { nodeId: string } | null;
  /** Swap or remove a card in a modular slot. Pass null cardTemplateId to empty the slot. */
  swapCard: (nodeId: string, slotId: string, cardTemplateId: string | null) => void;
  /** Add a new empty expansion slot to a device. */
  addSlot: (nodeId: string, slot: { label: string; slotFamily: string }) => void;
  addSlots: (nodeId: string, slots: { label: string; slotFamily: string }[]) => void;
  /** Update label / slotFamily on an existing installed slot. */
  updateSlot: (nodeId: string, slotId: string, patch: { label?: string; slotFamily?: string; hidden?: boolean }) => void;
  /** Remove a slot, its ports, descendant slots, and any edges connected to their ports. */
  removeSlot: (nodeId: string, slotId: string) => void;
  /** Device editor undo/redo of a slot edit (#412): put a device's slots, ports and the
   *  connections touching it back to a captured snapshot, as one undo step. */
  restoreDeviceSlotState: (nodeId: string, snapshot: DeviceSlotSnapshot) => void;
  setEditingNodeId: (id: string | null) => void;
  setCreatingNodeId: (id: string | null) => void;
  createAndEditDevice: (template: DeviceTemplate, position: { x: number; y: number }) => void;
  /** Cancel/Discard on a device placed by `createAndEditDevice` that was never applied:
   *  take it back off the schematic along with every canvas step pushed while its editor
   *  was open (slot edits, editor undo of them), not just the last one (#413). */
  discardProvisionalDevice: (nodeId: string) => void;
  addRoom: (label: string, position: { x: number; y: number }, size?: { width: number; height: number }) => void;
  /** Create a device from a library template for a plan that has no such device yet, and
   *  file it in a room of its own on the schematic so it is findable there. Returns the new
   *  node's id. */
  addDeviceForFloorplan: (template: DeviceTemplate, roomLabel: string) => string | undefined;
  /** A box on the schematic for every room of the plan that devices stand in, with those
   *  devices in it. Only devices that are in no box yet, or in the plan's collecting box,
   *  are moved; a box of the same name is used again. One undo step. */
  raumKaestenAusPlan: (pageId: string) => { kaesten: number; geraete: number };
  /** Create the device a plan symbol stands for and link the two. The other direction of
   *  addDeviceForFloorplan: there the schematic came first, here the drawing did. */
  addDeviceForPlanSymbol: (pageId: string, symbolId: string, position: { x: number; y: number }) => string | undefined;
  updateRoomLabel: (nodeId: string, label: string) => void;
  updateRoom: (nodeId: string, data: import("./types").RoomData) => void;
  updateAnnotation: (nodeId: string, data: Partial<import("./types").AnnotationData>) => void;
  toggleRoomLock: (nodeId: string) => void;
  /** Bring a room to the front, one step forward or back, or to the back where room boxes
   *  overlap (roomStacking.ts). Does nothing when the move would change nothing visible. */
  restackRoom: (nodeId: string, move: RoomStackMove) => void;
  toggleEquipmentRack: (nodeId: string) => void;
  addNote: (position: { x: number; y: number }) => void;
  updateNoteHtml: (nodeId: string, html: string) => void;
  reparentNode: (nodeId: string, absolutePosition: { x: number; y: number }, options?: { skipUndo?: boolean }) => void;
  /** Place a device inside a specific room (set parentId) by routing through
   *  reparentNode, so parentId stays consistent with geometry. Atomic: if the
   *  device's center would not land inside `roomId` (outside its bounds, or inside a
   *  nested room), nothing changes. `relativePosition` is relative to the room's
   *  top-left and defaults to (16,16). Returns true only if the device was actually
   *  placed (committed), false on any no-op/reject — so a caller can't mistake an
   *  unchanged "already in this room" device for a successful placement. Used by the
   *  bridge's place_device_in_room tool. */
  placeDeviceInRoom: (nodeId: string, roomId: string, relativePosition?: { x: number; y: number }) => boolean;
  /** FACE: set a room's size (bridge: fit_room, rack boxes). Keeps `measured` in step so a
   *  geometry check right after sees the new size before React Flow re-measures. */
  resizeRoom: (nodeId: string, size: { width: number; height: number }, options?: { skipUndo?: boolean }) => void;
  /** FACE: move several nodes at once (positions relative to their parent, as stored) — one undo
   *  step, cable tags re-anchored like after a drag. Used by the bridge's arrange_room. */
  setNodePositions: (positions: Record<string, { x: number; y: number }>, options?: { skipUndo?: boolean }) => void;
  /** FACE: drop the waypoints (own or auto) of these connections so auto-routing lays them anew. */
  clearEdgeWaypoints: (edgeIds: string[]) => void;
  /** FACE: switch connections to other handles of the same ports (choose_port_sides) — ids stay,
   *  one undo step. Waypoints the router laid for the old side go; the user's own stay. */
  setConnectionHandles: (changes: { id: string; sourceHandle: string; targetHandle: string }[]) => void;
  /** Re-evaluate room membership for every non-room node. Used after a room is
   *  created, resized, or moved so devices get parented/unparented to match
   *  the new layout. */
  reparentAllDevices: (options?: { skipUndo?: boolean }) => void;
  /** Called when a room's NodeResizer finishes. Snapshots undo and reconciles
   *  device membership against the new bounds. */
  onRoomResizeEnd: (nodeId: string) => void;
  /** Re-snap every node parented (directly or transitively) under `roomId` onto
   *  the ABSOLUTE grid. Room geometry changes (drag, edge resize) shift children
   *  by the origin delta, which is not grid-aligned when the origin sits off-grid
   *  — ports then miss the routing grid and cables to outside devices kink (#322).
   *  `extraIds` widens the pass to nodes no longer under the room — a shrink can
   *  detach a former child at its shifted (off-grid) absolute position. */
  snapRoomChildrenToGrid: (roomId: string, extraIds?: ReadonlySet<string>) => void;

  // Undo/Redo
  pushSnapshot: () => void;
  setPendingUndoSnapshot: () => void;
  clearPendingUndoSnapshot: () => void;
  flushPendingSnapshot: () => void;
  /** Run a composite mutation as exactly one undo step. Any pushUndo the wrapped actions
   *  perform collapses into a single entry holding the pre-batch state; if they change
   *  nothing, no undo entry is left behind. Synchronous callbacks only. */
  runAsSingleUndoStep: (fn: () => void) => void;
  /** Forget undo and redo — for a document that replaces the open one (FACE: opening an Odoo
   *  drawing), so undo cannot bring the previous document back into it. */
  clearUndoHistory: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  undoSize: number;
  redoSize: number;

  // Selection
  selectAll: () => void;
  /** Select exactly the given edge ids (deselecting all other edges and all nodes). */
  selectEdges: (ids: string[]) => void;

  // Custom templates
  addCustomTemplate: (template: DeviceTemplate) => void;
  updateCustomTemplate: (id: string, template: DeviceTemplate) => void;
  removeCustomTemplate: (deviceType: string) => void;
  clearAllCustomTemplates: () => void;
  addOwnedGear: (template: DeviceTemplate, quantity?: number) => void;
  setOwnedGear: (items: OwnedGearItem[]) => void;
  updateOwnedGearQuantity: (templateKey: string, quantity: number) => void;
  removeOwnedGear: (templateKey: string) => void;
  setShowOwnedGearPane: (show: boolean) => void;
  setLibraryActiveTab: (tab: "devices" | "owned") => void;

  // Custom template organization (#62)
  customTemplateGroups: CustomTemplateGroup[];
  customTemplateOrder: string[];
  customTemplateGroupAssignments: Record<string, string>;
  /** Own devices that live in the central library in Odoo, with their version and product.
   *  A key missing here is a device only this browser has (SPEC-odoo-device-library). */
  libraryMeta: LibraryMeta;
  /** Fold the central library just loaded from Odoo into the own devices (centralLibrary.ts). */
  applyCentralLibrary: (entries: CentralEntry[]) => { added: number; updated: number; removed: number };
  /** Odoo took this template (created, changed, uploaded): remember it as central at its version. */
  markCentral: (entry: Pick<CentralEntry, "key" | "version" | "productId" | "productName">) => void;
  /** Odoo archived this template: it is no longer central. */
  unmarkCentral: (key: string) => void;
  /** Put a template Odoo just stored (Claude's create/update) into the own devices as central —
   *  added or replaced, without telling the template sink again. */
  upsertCentralTemplate: (entry: CentralEntry) => void;
  reorderCustomTemplate: (deviceType: string, targetIndex: number) => void;
  moveCustomTemplateToGroup: (deviceType: string, groupId: string | null) => void;
  addCustomTemplateGroup: (label: string) => string;
  removeCustomTemplateGroup: (groupId: string) => void;
  renameCustomTemplateGroup: (groupId: string, label: string) => void;
  reorderCustomTemplateGroup: (groupId: string, newIndex: number) => void;
  toggleCustomGroupCollapsed: (groupId: string) => void;

  // Category order (#62)
  categoryOrder: string[] | null;  // null = use default CATEGORY_ORDER
  reorderCategory: (category: string, targetIndex: number) => void;
  resetCategoryOrder: () => void;

  // Edge data
  patchEdgeData: (edgeId: string, patch: Partial<import("./types").ConnectionData>) => void;
  batchPatchEdgeData: (changes: { edgeId: string; patch: Partial<import("./types").ConnectionData> }[]) => void;

  // Stub conversion (real React Flow nodes for the labels)
  convertEdgeToStubs: (edgeId: string, opts?: { silentBundleToast?: boolean }) => void;
  collapseStubsForEdge: (edgeId: string) => void;
  /** Stub every listed connection that isn't stubbed already, as one undo step (#349).
   *  Already-stubbed connections are left exactly as they are. */
  convertEdgesToStubs: (edgeIds: string[]) => void;
  /** Show every listed stubbed connection in full again, as one undo step (#349). Both
   *  legs of one stubbed connection may be listed; it collapses once. */
  collapseStubsForEdges: (edgeIds: string[]) => void;
  /** What a newly drawn connection becomes — a routed wire, or stubbed at both ends (#353). */
  defaultConnectionType: DefaultConnectionType;
  setDefaultConnectionType: (type: DefaultConnectionType) => void;

  // Manual edge routing
  /** Add one routing handle to `edgeId` at a canvas position, selecting the edge so the
   *  new handle is visible. Shared by "Add Handle" and double-click on a connection.
   *  Returns false when the edge has no drawn route to project onto yet. */
  addRoutingHandleAt: (edgeId: string, flowX: number, flowY: number) => boolean;
  setManualWaypoints: (edgeId: string, waypoints: { x: number; y: number }[]) => void;
  clearManualWaypoints: (edgeId: string) => void;
  /** Strip manual waypoints from EVERY connection so the whole schematic re-auto-routes
   *  from scratch. Undoable. Useful for vetting auto-route without resetting edges one by one. */
  clearAllManualWaypoints: () => void;
  deviceContextMenu: { nodeId: string; screenX: number; screenY: number } | null;
  setDeviceContextMenu: (menu: { nodeId: string; screenX: number; screenY: number } | null) => void;
  /** UI state: the bulk device property panel is open for the current multi-selection. */
  bulkDeviceEditOpen: boolean;
  setBulkDeviceEditOpen: (open: boolean) => void;
  /** UI state: the bulk connection property panel is open for the current multi-selection. */
  bulkConnectionEditOpen: boolean;
  setBulkConnectionEditOpen: (open: boolean) => void;
  edgeContextMenu: { edgeId: string; screenX: number; screenY: number; flowX: number; flowY: number; initialEdit?: "length" } | null;
  roomContextMenu: { nodeId: string; screenX: number; screenY: number } | null;
  stubLabelContextMenu: { nodeId: string; screenX: number; screenY: number } | null;
  textStubContextMenu: { nodeId: string; screenX: number; screenY: number } | null;
  portContextMenu: { nodeId: string; portId: string; screenX: number; screenY: number } | null;

  // Centralized edge routing
  routedEdges: Record<string, RoutedEdge>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  routingDebugData: any;
  recomputeRoutes: (rfInstance: ReactFlowInstance) => void;
  computeSimpleRoutes: (rfInstance: ReactFlowInstance) => void;
  /** Abort the in-flight auto-route pass (#207); keeps already-applied routes, clears isRouting. */
  cancelRouting: () => void;

  // Auto-route toggle
  autoRoute: boolean;
  toggleAutoRoute: () => void;
  /** Transient stash of per-edge waypoint state captured when toggling auto-route ON.
   *  Consumed (and cleared) when toggling back OFF so edges revert to their pre-toggle appearance.
   *  null = had no waypoints (L-shape), object = had waypoints. Not persisted/exported. */
  _edgeWaypointStash: Record<string, { manualWaypoints: { x: number; y: number }[]; autoRouteWaypoints?: boolean } | null> | null;
  /** When true, the auto-route-off confirmation dialog is shown */
  autoRouteConfirmPending: boolean;
  /** Complete the pending toggle-off with the user's choice (true = keep A* routes, false = restore previous) */
  confirmAutoRouteOff: (preserve: boolean) => void;
  /** Cancel the pending toggle-off (dismiss dialog, auto-route stays ON) */
  cancelAutoRouteOff: () => void;

  // Edge interaction hitbox width (pixels)
  edgeHitboxSize: number;
  setEdgeHitboxSize: (size: number) => void;

  // Debug
  debugEdges: boolean;
  debugShowLabels: boolean;
  debugShowObstacles: boolean;
  debugShowPenalties: boolean;
  debugShowWaypoints: boolean;
  debugShowGrid: boolean;
  toggleDebugEdges: () => void;
  routingParamVersion: number;
  bumpRoutingParams: () => void;

  // Resize snap guides (shown while resizing rooms)
  resizeGuides: import("./snapUtils").GuideLine[];
  setResizeGuides: (guides: import("./snapUtils").GuideLine[]) => void;

  // Demo state — true when the demo schematic was auto-loaded for first-time visitors
  isDemo: boolean;

  // Drag state — edges freeze during drag and recalculate on drop
  isDragging: boolean;
  isRouting: boolean;
  overlapNodeId: string | null;

  // Print view (printView toggle is ephemeral; paper/orientation/scale are persisted)
  printView: boolean;
  printPaperId: string;
  printOrientation: Orientation;
  printScale: number;
  printCustomWidthIn: number;
  printCustomHeightIn: number;
  printOriginOffsetX: number;
  printOriginOffsetY: number;
  /** Print view title block shown on pages and in the PDF; hiding it gives its band to the drawing (#388). */
  printTitleBlockEnabled: boolean;
  // Color key / signal legend for print view
  colorKeyEnabled: boolean;
  colorKeyCorner: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  colorKeyColumns: number;
  colorKeyPage: "first" | "last" | "all";
  colorKeyOverrides: Partial<Record<SignalType, boolean>> | undefined;
  cableCosts: Record<string, number> | undefined;
  setCableCost: (key: string, cost: number | undefined) => void;
  // Connection bundles — groups of ≥2 connections sharing one physical trunk (membership on edge.data.bundleId)
  bundles: Record<string, BundleMeta>;
  createBundle: (edgeIds: string[]) => void;
  dissolveBundle: (bundleId: string) => void;
  addToBundle: (bundleId: string, edgeIds: string[]) => void;
  removeFromBundle: (edgeIds: string[]) => void;
  setBundleMeta: (bundleId: string, patch: Partial<BundleMeta>) => void;
  setBundleTrunkWaypoints: (bundleId: string, trunkWaypoints: { x: number; y: number }[]) => void;
  // Room distance + cable-length estimation (#146)
  roomDistances: Record<string, number> | undefined;
  distanceSettings: DistanceSettings | undefined;
  /** Extras and installation zone for cables measured on floor plans; undefined = defaults. */
  kabelEinstellungen: KabelEinstellungen | undefined;
  setKabelEinstellungen: (partial: Partial<KabelEinstellungen>) => void;
  /** FACE: the drawing's VLAN table and network settings (SPEC-netzwerk-vlan.md). */
  netzwerk: NetzwerkEinstellungen;
  /** Change the network settings (JAP operation, routing, Wi-Fi native VLAN). Not the VLAN list. */
  setNetzwerkEinstellungen: (patch: Partial<Omit<NetzwerkEinstellungen, "vlans">>) => void;
  /** Add a VLAN from a profile; returns its key. */
  addNetzwerkVlan: (profil: string) => string;
  /** Change a VLAN; the key stays. Values from the IT stay unless `auchItWerte`. */
  updateNetzwerkVlan: (key: string, patch: Partial<Omit<NetzwerkVlan, "key">>, auchItWerte?: boolean) => void;
  /** Remove a VLAN no port points at. Returns false (and changes nothing) while ports use it. */
  removeNetzwerkVlan: (key: string) => boolean;
  /** „Standard-VLANs“: add the standard VLANs the table lacks, then pre-assign every port without one. */
  addStandardVlans: () => void;
  /** Put ports into a VLAN by key (undefined clears). `ports` = "nodeId:portId". */
  setPortVlan: (ports: string[], vlanKey: string | undefined) => void;
  /** Set a switch port by hand (SPEC C): merges into its setting and marks it `manuell`. */
  setSwitchPort: (nodeId: string, portId: string, patch: Partial<SwitchPortConfig>) => void;
  /** „Automatik wiederherstellen“: the automatic takes these ports (all of the switch when omitted) back. */
  resetSwitchPorts: (nodeId: string, portIds?: string[]) => void;
  /** Switch-wide settings (SPEC D). Keys set to undefined are removed. */
  setSwitchConfig: (nodeId: string, patch: Partial<SwitchGeraetConfig>) => void;
  setRoomDistance: (roomIdA: string, roomIdB: string, distance: number | undefined) => void;
  clearRoomDistance: (roomIdA: string, roomIdB: string) => void;
  setDistanceSettings: (partial: Partial<DistanceSettings>) => void;
  setPrintTitleBlockEnabled: (v: boolean) => void;
  setColorKeyEnabled: (v: boolean) => void;
  setColorKeyCorner: (c: "top-left" | "top-right" | "bottom-left" | "bottom-right") => void;
  setColorKeyColumns: (n: number) => void;
  setColorKeyPage: (p: "first" | "last" | "all") => void;
  setColorKeyOverrides: (o: Partial<Record<SignalType, boolean>> | undefined) => void;
  setPrintView: (v: boolean) => void;
  setPrintPaperId: (id: string) => void;
  setPrintOrientation: (o: Orientation) => void;
  setPrintScale: (s: number) => void;
  setPrintCustomWidthIn: (w: number) => void;
  setPrintCustomHeightIn: (h: number) => void;
  setPrintOriginOffset: (x: number, y: number) => void;

  // Title block
  titleBlock: TitleBlock;
  setTitleBlock: (tb: TitleBlock) => void;
  /** The planning company's identity block — editor setting, snapshotted into the file. */
  companyProfile: CompanyProfile;
  setCompanyProfile: (profile: CompanyProfile) => void;
  titleBlockLayout: TitleBlockLayout;
  setTitleBlockLayout: (layout: TitleBlockLayout) => void;

  // Signal colors & line styles
  signalColors: Partial<Record<SignalType, string>> | undefined;
  /** Measured wall attenuation, overriding the calibrated defaults. Travels in the
   *  project file, because a calibration belongs to the company, not the machine. */
  wallMaterials: Partial<Record<WallMaterial, WallMaterialSpec>> | undefined;
  setWallMaterial: (material: WallMaterial, spec: WallMaterialSpec | undefined) => void;
  setSignalColors: (colors: Partial<Record<SignalType, string>>) => void;
  signalLineStyles: Partial<Record<SignalType, LineStyle>> | undefined;
  setSignalLineStyles: (styles: Partial<Record<SignalType, LineStyle>>) => void;

  /** The open file's own custom types (`SchematicFile.customTypes` as loaded): the type
   *  registry's `document` layer. Saves write what the drawing uses, not this verbatim. */
  documentTypes: CustomTypeDefs;
  /** Replace the open document's copy of a type (Preferences ▸ Custom types edits the
   *  library and, when the file carries the same id, this copy too). No-op when absent. */
  updateDocumentType: (kind: CustomTypeKind, def: { id: string }) => void;

  // Report layouts (pack list PDF settings, etc.)
  reportLayouts: Record<string, unknown>;
  setReportLayout: (key: string, layout: unknown) => void;
  reportHiddenColumns: Record<string, string[]>;
  /** Pass `undefined` to forget the preference entirely, restoring whatever default the
   *  table computes for itself (the Patch Panel Schedule's automatic single-face columns). */
  setReportHiddenColumns: (tableId: string, columnIds: string[] | undefined) => void;
  globalReportHeaderLayout: TitleBlockLayout | null;
  globalReportFooterLayout: TitleBlockLayout | null;
  setGlobalReportHeaderLayout: (layout: TitleBlockLayout) => void;
  setGlobalReportFooterLayout: (layout: TitleBlockLayout) => void;

  // View options
  hiddenSignalTypes: string;
  hiddenPinSignalTypes: string;
  hideUnconnectedPorts: boolean;
  templateHiddenSignals: Record<string, SignalType[]>;
  toggleSignalTypeVisibility: (type: SignalType) => void;
  togglePinSignalTypeVisibility: (type: SignalType) => void;
  setHideUnconnectedPorts: (hide: boolean) => void;
  showPortCounts: boolean;
  setShowPortCounts: (show: boolean) => void;
  setTemplateHiddenSignals: (templateId: string, hidden: SignalType[]) => void;
  showAllSignalTypes: () => void;

  // Template presets
  templatePresets: Record<string, TemplatePreset>;
  setTemplatePreset: (templateId: string, preset: TemplatePreset | null) => void;

  // Favorite templates
  favoriteTemplates: string[];
  toggleFavoriteTemplate: (templateKey: string) => void;

  // Scroll behavior (#19)
  scrollConfig: ScrollConfig;
  setScrollConfig: (v: ScrollConfig) => void;

  // Cable naming scheme (#1)
  cableNamingScheme: "sequential" | "type-prefix";
  setCableNamingScheme: (v: "sequential" | "type-prefix") => void;

  // Label case preference — purely a display-time transform; data is never mutated.
  labelCase: LabelCaseMode;
  setLabelCase: (mode: LabelCaseMode) => void;

  // Left-drag canvas behavior: select box (default) or pan viewport.
  panMode: PanMode;
  setPanMode: (mode: PanMode) => void;

  // ISO 4217 currency code for cost display in reports (#158).
  currency: string;
  setCurrency: (code: string) => void;

  // Project lifecycle status (#P2-007). undefined = treated as Active.
  status: ProjectStatus | undefined;
  setProjectStatus: (status: ProjectStatus | undefined) => void;

  // Incompatible connection dialog (#6)
  pendingIncompatibleConnection: {
    connection: Connection;
    sourcePort: Port;
    targetPort: Port;
    reason: "signal-mismatch" | "connector-mismatch";
    /** When set, the adapter replaces this existing connection instead of joining a new one (#306). */
    replaceEdgeId?: string;
  } | null;
  dismissIncompatibleDialog: () => void;
  forceIncompatibleConnection: () => void;
  /** Returns false when a replace-mode insertion could not resolve both adapter
   *  legs, in which case nothing was committed (#306). */
  insertAdapterBetween: (template: DeviceTemplate) => boolean;

  // Port-edit revalidation dialog (#306): connections a port edit made invalid
  pendingPortEditConflicts: PortEditConflict[] | null;
  resolvePortEditConflict: (edgeId: string, action: "disconnect" | "keep" | "adapter", adapterTemplate?: DeviceTemplate) => void;
  resolveAllPortEditConflicts: (action: "disconnect" | "keep") => void;
  dismissPortEditConflicts: () => void;

  // Adapter visibility (#adapter-overhaul)
  hideAdapters: boolean;
  setHideAdapters: (hide: boolean) => void;
  /** Set of node IDs for adapters that should be visually hidden */
  hiddenAdapterNodeIds: Set<string>;
  /** Set of edge IDs that are the "hidden half" of a virtual edge pair (no route, invisible) */
  hiddenVirtualEdgeIds: Set<string>;
  /** Map from edge ID to gradient colors for virtual edges bridging different signal types */
  virtualEdgeGradients: Record<string, { sourceColor: string; targetColor: string }>;

  // Patch panel view (#232)
  /** Transient: edge currently being patched from the Patch Panels page (assign mode). */
  patchAssignEdgeId: string | null;
  /** Transient: edge whose circuit is hover-traced on the Patch Panels page. */
  patchTracedEdgeId: string | null;
  setPatchAssignEdge: (edgeId: string | null) => void;
  setPatchTracedEdge: (edgeId: string | null) => void;
  /** Append a hop. Returns false (no-op) if the port is occupied or args don't resolve. */
  addEdgePatchHop: (edgeId: string, hop: PatchHop) => boolean;
  /** Remove all hops + segment overrides from a connection. */
  clearEdgePatchHops: (edgeId: string) => void;
  /** Take one panel port out of the connection that runs through it; the others stay. */
  removePatchHop: (panelNodeId: string, portId: string) => void;
  /** Set/merge one segment's override. Empty strings clear the field. */
  setPatchSegmentOverride: (edgeId: string, segIndex: number, patch: PatchSegmentOverride) => void;
  /** Create an off-canvas patch panel device from a template. Returns the node id. */
  addOffCanvasPanel: (template: DeviceTemplate) => string;
  /** Toggle a patch panel between canvas and off-canvas. Blocked (returns false) when
   *  moving OFF canvas with wired edges attached. */
  setPanelOffCanvas: (nodeId: string, offCanvas: boolean) => boolean;
  /** Single-instance page: returns the existing page id when one already exists. */
  addPatchPanelPage: () => string;
  removePatchPanelPage: (pageId: string) => void;
  renamePatchPanelPage: (pageId: string, label: string) => void;

  // Line jumps (#18)
  showLineJumps: boolean;
  setShowLineJumps: (show: boolean) => void;

  /** Canvas minimap visibility — editor preference, persisted to localStorage. (#210) */
  showMinimap: boolean;
  setShowMinimap: (show: boolean) => void;

  /** MCP bridge (Beta): lets Claude read/edit the schematic live via the local
   *  MCP server. Persisted editor prefs; status is ephemeral, set by the bridge. */
  mcpBridgeEnabled: boolean;
  mcpBridgeToken: string;
  mcpBridgePort: number;
  mcpBridgeMode: McpBridgeMode;
  mcpRelayEnabled: boolean;
  mcpBridgeStatus: "off" | "connecting" | "connected" | "error";
  mcpBridgeStatusDetail?: string;
  setMcpBridgeEnabled: (enabled: boolean) => void;
  setMcpBridgeToken: (token: string) => void;
  setMcpBridgePort: (port: number) => void;
  setMcpBridgeMode: (mode: McpBridgeMode) => void;
  setMcpRelayEnabled: (enabled: boolean) => void;

  /** Rack: show connector-level face-plate detail (default off; advanced) */
  showFacePlateDetail: boolean;
  setShowFacePlateDetail: (show: boolean) => void;

  // Connection labels (#5, #61)
  /** @deprecated Use showCableIdLabels instead */
  showConnectionLabels: boolean;
  setShowConnectionLabels: (show: boolean) => void;
  showCableIdLabels: boolean;
  setShowCableIdLabels: (show: boolean) => void;
  showCustomLabels: boolean;
  setShowCustomLabels: (show: boolean) => void;
  /** Show cable-length labels on connections (#100). Opt-in; off by default. */
  showCableLengthLabels: boolean;
  setShowCableLengthLabels: (show: boolean) => void;
  cableIdGap: number;
  setCableIdGap: (gap: number) => void;
  cableIdMidOffset: number;
  setCableIdMidOffset: (offset: number) => void;
  cableIdLabelMode: "endpoint" | "midpoint";
  setCableIdLabelMode: (mode: "endpoint" | "midpoint") => void;
  stubLabelShowArrow: boolean;
  setStubLabelShowArrow: (show: boolean) => void;
  stubLabelShowPort: boolean;
  setStubLabelShowPort: (show: boolean) => void;
  stubLabelShowRoom: boolean;
  setStubLabelShowRoom: (show: boolean) => void;
  stubLabelPageMode: StubLabelPageMode;
  setStubLabelPageMode: (mode: StubLabelPageMode) => void;
  useShortNames: boolean;
  setUseShortNames: (use: boolean) => void;
  wrapDeviceLabels: boolean;
  setWrapDeviceLabels: (wrap: boolean) => void;

  /** Default device header color (#354). The app preference is an editor preference shared
   *  by every project on this machine (localStorage); the project override travels with the
   *  schematic file and wins where set. Both apply to devices placed from here on —
   *  devices already on the canvas are never recolored. */
  appDefaultDeviceHeaderColor: string | undefined;
  setAppDefaultDeviceHeaderColor: (color: string | undefined) => void;
  defaultDeviceHeaderColor: string | undefined;
  setDefaultDeviceHeaderColor: (color: string | undefined) => void;

  /** Default stub tag mode (#377) — what both tags of a newly stubbed connection print.
   *  Same shape as the default header color: the app preference lives in localStorage and
   *  applies to every project; the project override travels with the file and wins where
   *  set. Stamped when a connection is stubbed; tags already on the canvas never change. */
  appDefaultStubLabelMode: import("./types").StubLabelMode;
  setAppDefaultStubLabelMode: (mode: import("./types").StubLabelMode) => void;
  defaultStubLabelMode: import("./types").StubLabelMode | undefined;
  setDefaultStubLabelMode: (mode: import("./types").StubLabelMode | undefined) => void;
  /** Set what a stub tag prints on BOTH tags of its stubbed connection, as one undo step —
   *  the two tags are one cable, so they never disagree about it (#376). */
  setStubLabelMode: (nodeId: string, mode: import("./types").StubLabelMode) => void;
  /** Flip a stub tag between "full" and "cableId" (and its partner with it), one undo step. */
  toggleStubLabelMode: (nodeId: string) => void;
  patchStubLabelData: (nodeId: string, patch: Partial<import("./types").StubLabelData>) => void;
  /** Attach a free-text stub to a single device port (#196). No edge/connection is
   *  created; the new node starts in edit mode. */
  addTextStub: (nodeId: string, portId: string) => void;
  /** Update a text stub's free text. */
  updateTextStubText: (nodeId: string, text: string) => void;
  cableIdMap: Record<string, string>;
  recomputeCableIds: () => void;

  // Template import/export (#12/#26)
  exportCustomTemplates: () => DeviceTemplate[];
  /** Merges templates into the library: same key (id) overwrites, unknown key is appended.
   *  Returns what actually happened so callers can report honest counts.
   *  `customTypes`: the archive's user types (a device archive carries the library). */
  importCustomTemplates: (templates: DeviceTemplate[], customTypes?: CustomTypeDefs) => { added: number; updated: number; skipped: number };

  // Cloud storage
  cloudSchematicId: string | null;
  cloudSavedAt: string | null;
  setCloudSchematicId: (id: string | null) => void;
  setCloudSavedAt: (ts: string | null) => void;
  /** FACE: the Odoo drawing this content belongs to (SPEC-odoo-drawings.md). Kept with the
   *  browser backup like cloudSchematicId and reset by the same loads, so Ctrl+S can never
   *  write unrelated content into it. */
  odooDrawing: OdooDrawingRef | null;
  setOdooDrawing: (ref: OdooDrawingRef | null) => void;

  // Rack builder pages
  pages: SchematicPage[];
  /** "schematic" for the main signal flow, or a page ID for rack elevation pages */
  activePage: string;
  setActivePage: (pageId: string) => void;
  addRackPage: (label: string) => string;
  removeRackPage: (pageId: string) => void;
  renameRackPage: (pageId: string, label: string) => void;
  addRack: (pageId: string, rack: Omit<RackData, "id">) => string;
  removeRack: (pageId: string, rackId: string) => void;
  updateRack: (pageId: string, rackId: string, patch: Partial<RackData>) => void;
  addRackPlacement: (pageId: string, placement: Omit<RackDevicePlacement, "id">) => string;
  /** Drop a device into a rack, routing to direct/half/shelf-mount based on its physical
   *  dimensions (see `inferRackForm`). Returns the resulting placement id, or null on
   *  rejection (oversize device). For half-rack form, `preferredHalfRackSide` honors the
   *  cursor's intent at drop time and only flips if that side is occupied. */
  addPlacementSmart: (
    pageId: string,
    rackId: string,
    deviceNodeId: string,
    uPosition: number,
    face: "front" | "rear",
    preferredHalfRackSide?: "left" | "right",
    markShelfCreatedByBridge?: boolean,
  ) => { ok: true; placementId: string; shelfId?: string } | { ok: false; reason: "oversize" | "no-page" | "no-device" };
  removeRackPlacement: (pageId: string, placementId: string) => void;
  updateRackPlacement: (pageId: string, placementId: string, patch: Partial<RackDevicePlacement>) => void;
  addRackAccessory: (pageId: string, accessory: Omit<RackAccessory, "id">) => string;
  updateRackAccessory: (pageId: string, accessoryId: string, patch: Partial<RackAccessory>) => void;
  removeRackAccessory: (pageId: string, accessoryId: string) => void;
  /** Remove a shelf with its mounted devices, returning them to the unracked pool. */
  removeRackAccessoryWithOccupants: (pageId: string, accessoryId: string) => void;
  /** Mount a device on a shelf accessory (face/uPosition inherited from the shelf). */
  addShelfMountedDevice: (pageId: string, shelfId: string, deviceNodeId: string) => string | null;
  /** Check if a U range is available in a rack for placement */
  isRackSlotAvailable: (pageId: string, rackId: string, uPosition: number, heightU: number, face: "front" | "rear", halfRackSide?: "left" | "right", excludePlacementId?: string, excludeAccessoryId?: string) => boolean;
  /** Link a schematic room to a rack-builder rack (and update both sides atomically). */
  linkRoomToRack: (roomId: string, pageId: string, rackId: string) => void;
  /** Remove the link between a room and its rack. */
  unlinkRoom: (roomId: string) => void;
  // Print sheet page CRUD
  addPrintSheetPage: (label?: string) => string;
  removePrintSheetPage: (pageId: string) => void;
  renamePrintSheetPage: (pageId: string, label: string) => void;
  duplicateRackPage: (pageId: string) => string;
  duplicatePrintSheetPage: (pageId: string) => string;
  addViewport: (pageId: string, viewport: Omit<PrintViewport, "id">) => string;
  updateViewport: (pageId: string, viewportId: string, patch: Partial<PrintViewport>) => void;
  removeViewport: (pageId: string, viewportId: string) => void;
  setPrintSheetPaper: (pageId: string, paperId: string, orientation: "landscape" | "portrait", customWidthIn?: number, customHeightIn?: number) => void;
  // FACE: Verteiler pages (SPEC-verteilerplan.md). The edits live in src/verteiler/model.ts;
  // these wrap them with undo. Element edits that would make the Verteiler wrong throw a
  // VerteilerFehler before anything changes.
  /** A new Verteiler page; `patch` sets its head in the same undo step (MCP create_verteiler). */
  addVerteilerPage: (label?: string, patch?: Partial<Omit<VerteilerPage, "id" | "type" | "elemente" | "notizen" | "layout">>) => string;
  /** Any edit of one Verteiler page as one undo step (MCP commands that change several
   *  things at once). A VerteilerFehler thrown by `fn` leaves everything as it was. */
  editVerteiler: (pageId: string, fn: (p: VerteilerPage) => VerteilerPage) => void;
  updateVerteilerPage: (pageId: string, patch: Partial<Omit<VerteilerPage, "id" | "type" | "elemente" | "notizen" | "layout">>) => void;
  removeVerteilerPage: (pageId: string) => void;
  renameVerteilerPage: (pageId: string, label: string) => void;
  duplicateVerteilerPage: (pageId: string) => string;
  /** Add one or more elements behind `parentId` ("einspeisung" or an element id) as one undo step. */
  addVerteilerElemente: (pageId: string, parentId: string, neu: NeuesElement[], index?: number) => string[];
  updateVerteilerElement: (pageId: string, elementId: string, patch: Partial<Omit<VerteilerElement, "id" | "parentId">>) => void;
  moveVerteilerElement: (pageId: string, elementId: string, parentId: string, index?: number) => void;
  /** A copy right behind the element, with everything it feeds when `mitDahinter`. Returns the new ids. */
  duplicateVerteilerElement: (pageId: string, elementId: string, mitDahinter?: boolean) => string[];
  /** Remove an element and everything it feeds. */
  removeVerteilerElement: (pageId: string, elementId: string) => void;
  /** Merge hand changes to the picture; hand changes for missing elements are dropped. */
  setVerteilerLayout: (pageId: string, patch: Partial<VerteilerLayoutOverrides>) => void;
  addVerteilerNotiz: (pageId: string, notiz: Omit<VerteilerNotiz, "id">) => string;
  updateVerteilerNotiz: (pageId: string, notizId: string, patch: Partial<Omit<VerteilerNotiz, "id">>) => void;
  removeVerteilerNotiz: (pageId: string, notizId: string) => void;
  /** Write every derived Kennzeichen in as hand-set, so adding a circuit renumbers nothing. */
  festschreibenVerteilerKennzeichen: (pageId: string) => void;
  // Floorplan page CRUD — a scaled plan drawing built on an architect's underlay
  addFloorplanPage: (label?: string, kind?: FloorplanKind) => string;
  /** Switch the plan type and apply its preset texts (legend title, notes heading,
   *  revision headers, drawing block field labels, label template). */
  /** Lay a former plan kind's preset over the page: headings, per-line numbering for every
   *  group (loudspeaker), the heatmap (wifi). The page keeps no kind (SPEC-plan-gewerke.md). */
  applyFloorplanPreset: (pageId: string, kind: FloorplanKind) => void;
  /** Renumber one amplifier line 1…n in placement order. */
  renumberFloorplanLine: (pageId: string, lineNo: string) => void;
  /** Bind the plan's lines to the schematic's amplifier channels: a line per channel with
   *  speakers, placed symbols moved onto their channel's line. */
  syncFloorplanLines: (pageId: string) => { addedLineNos: string[]; relabeledCount: number };
  /** Change a line's binding, mode, tap, name — or its number (newLineNo relabels its symbols). */
  updateFloorplanLine: (pageId: string, lineNo: string, patch: Partial<Omit<FloorplanLine, "lineNo">> & { newLineNo?: string }) => void;
  /** How one speaker output of an amplifier is run: mode, tap, bridged. A key set to
   *  undefined is cleared. Every plan that shows the channel follows. */
  setAmpChannel: (nodeId: string, portId: string, patch: Partial<AmpChannelSetting>) => void;
  /** Drop a line's registry entry. Its symbols keep their number. */
  removeFloorplanLine: (pageId: string, lineNo: string) => void;
  /** A new breaker with its cable in a Verteiler, and the symbols put on it — one undo
   *  step. Returns the cable's id; throws a VerteilerFehler when the place cannot feed it. */
  newStromkreisForSymbols: (planId: string, symbolIds: string[], verteilerId: string, parentId: string, vorlage: StromkreisVorlage, ziel: string) => string;
  /** The circuit whose symbols the floor plan selects once it is open ("Im Grundriss
   *  zeigen" in the Verteiler); the floor plan takes it and clears it. Not saved. */
  stromkreisFokus: { pageId: string; abgangId: string } | null;
  setStromkreisFokus: (ref: { pageId: string; abgangId: string } | null) => void;
  /** Patch several symbols in one undo step (label placement presets). */
  updateFloorplanSymbols: (pageId: string, symbolIds: string[], patch: Partial<Omit<FloorplanSymbol, "id">>) => void;
  /** A different patch per symbol in one step — the selection turned or nudged by a key,
   *  each symbol from its own rotation and position, undone with one ⌘Z. */
  patchFloorplanSymbols: (pageId: string, patches: Record<string, Partial<Omit<FloorplanSymbol, "id">>>) => void;
  removeFloorplanPage: (pageId: string) => void;
  renameFloorplanPage: (pageId: string, label: string) => void;
  duplicateFloorplanPage: (pageId: string) => string;
  setFloorplanPaper: (pageId: string, paperId: string, orientation: "landscape" | "portrait", customWidthIn?: number, customHeightIn?: number) => void;
  /** Change the drawing scale. The underlay is re-fitted so the plan keeps covering the
   *  same real-world extent; symbols keep their paper positions. */
  setFloorplanScale: (pageId: string, scaleDenominator: number) => void;
  updateFloorplanPage: (pageId: string, patch: Partial<Pick<FloorplanPage, "showTitleBlock" | "symbolSizeMm" | "labelSizeMm" | "labelTemplate" | "hideCoverages" | "hidePlanning" | "hideStromkreise" | "stromkreisFarben" | "rotateStepDeg" | "deckenhoeheM" | "hideCables" | "geschoss" | "hideRooms" | "roomsInPdf" | "raumWandEbene">>) => void;
  setFloorplanUnderlay: (pageId: string, underlay: FloorplanUnderlay | undefined) => void;
  updateFloorplanUnderlay: (pageId: string, patch: Partial<FloorplanUnderlay>) => void;
  /** Resolve a measured reference distance: an unlocked underlay is resized to the page's
   *  scale (computeCalibration), a locked one stays and the page's scale changes instead. */
  calibrateFloorplan: (pageId: string, pickA: { x: number; y: number }, pickB: { x: number; y: number }, realDistanceMm: number) => boolean;
  addFloorplanGroup: (pageId: string, group?: Partial<Omit<FloorplanSymbolGroup, "id">>) => string;
  updateFloorplanGroup: (pageId: string, groupId: string, patch: Partial<Omit<FloorplanSymbolGroup, "id">>) => void;
  /** Remove a group. Its symbols move to `reassignToGroupId`, or are deleted with it. */
  removeFloorplanGroup: (pageId: string, groupId: string, reassignToGroupId?: string) => void;
  addFloorplanSymbol: (pageId: string, symbol: Omit<FloorplanSymbol, "id" | "label"> & { label?: string }) => string;
  updateFloorplanSymbol: (pageId: string, symbolId: string, patch: Partial<Omit<FloorplanSymbol, "id">>) => void;
  removeFloorplanSymbol: (pageId: string, symbolId: string) => void;
  /** Renumber a group's symbols sequentially from `startLabel`, in placement order. */
  renumberFloorplanGroup: (pageId: string, groupId: string, startLabel: string) => void;
  updateFloorplanLegend: (pageId: string, patch: Partial<FloorplanLegendBox>) => void;
  updateFloorplanDrawingBlock: (pageId: string, patch: Partial<FloorplanDrawingBlock>) => void;
  addFloorplanNote: (pageId: string, note: Partial<Omit<FloorplanNote, "id">> & Pick<FloorplanNote, "positionMm">) => string;
  updateFloorplanNote: (pageId: string, noteId: string, patch: Partial<Omit<FloorplanNote, "id">>) => void;
  removeFloorplanNote: (pageId: string, noteId: string) => void;
  addFloorplanMask: (pageId: string, mask: Omit<FloorplanMask, "id">) => string;
  updateFloorplanMask: (pageId: string, maskId: string, patch: Partial<Omit<FloorplanMask, "id">>) => void;
  removeFloorplanMask: (pageId: string, maskId: string) => void;
  addFloorplanCoverage: (pageId: string, coverage: Omit<FloorplanCoverage, "id">) => string;
  updateFloorplanCoverage: (pageId: string, coverageId: string, patch: Partial<Omit<FloorplanCoverage, "id">>) => void;
  removeFloorplanCoverage: (pageId: string, coverageId: string) => void;
  addFloorplanProjection: (pageId: string, projection: Omit<FloorplanProjection, "id">, symbolRotationDeg?: number) => string;
  /** Patch a projection and, in the same undo step, move or turn its projector symbol —
   *  the distance slider and the handles on the sheet do both at once. `continuing` marks
   *  every step of a drag after the first, so one drag is one undo step. */
  updateFloorplanProjection: (
    pageId: string,
    projectionId: string,
    patch: Partial<Omit<FloorplanProjection, "id">>,
    options?: { symbolPositionMm?: { x: number; y: number }; symbolRotationDeg?: number; continuing?: boolean },
  ) => void;
  removeFloorplanProjection: (pageId: string, projectionId: string) => void;
  addFloorplanWall: (pageId: string, wall: Omit<FloorplanWall, "id">) => string;
  /** Many walls at once — an import from the PDF — as a single undo step. */
  addFloorplanWalls: (pageId: string, walls: Omit<FloorplanWall, "id">[]) => string[];
  updateFloorplanWall: (pageId: string, wallId: string, patch: Partial<Omit<FloorplanWall, "id">>) => void;
  removeFloorplanWall: (pageId: string, wallId: string) => void;
  /** Beams and trusses; several at once are one undo step. */
  addFloorplanStructures: (pageId: string, structures: Omit<FloorplanStructure, "id">[]) => string[];
  /** `continuing` marks every step of a drag after the first, so one drag is one undo step. */
  updateFloorplanStructure: (pageId: string, structureId: string, patch: Partial<Omit<FloorplanStructure, "id">>, continuing?: boolean) => void;
  removeFloorplanStructure: (pageId: string, structureId: string) => void;
  /** Cables drawn on a floor plan (SPEC-grundriss-kabel.md). */
  addFloorplanCable: (pageId: string, cable: Omit<FloorplanCable, "id">) => string;
  /** `continuing` marks every step of a drag after the first, so one drag is one undo step. */
  updateFloorplanCable: (pageId: string, cableId: string, patch: Partial<Omit<FloorplanCable, "id">>, continuing?: boolean) => void;
  removeFloorplanCable: (pageId: string, cableId: string) => void;
  /** Cable ducts and trays. */
  addFloorplanTrasse: (pageId: string, trasse: Omit<FloorplanTrasse, "id">) => string;
  updateFloorplanTrasse: (pageId: string, trasseId: string, patch: Partial<Omit<FloorplanTrasse, "id">>, continuing?: boolean) => void;
  /** Rooms of a floor plan (SPEC-raeume.md). setFloorplanRooms replaces the whole list in one undo step. */
  setFloorplanRooms: (pageId: string, rooms: FloorplanRoom[]) => void;
  addFloorplanRoom: (pageId: string, room: Omit<FloorplanRoom, "id">) => string;
  updateFloorplanRoom: (pageId: string, roomId: string, patch: Partial<Omit<FloorplanRoom, "id">>, continuing?: boolean) => void;
  removeFloorplanRoom: (pageId: string, roomId: string) => void;
  removeFloorplanTrasse: (pageId: string, trasseId: string) => void;
  /** A riser point on this plan and on the plans of the storeys it reaches (default: one
   *  below, one above). Plans without a storey take it from their name first. Returns its id. */
  addSteigepunkt: (pageId: string, positionMm: { x: number; y: number }, bereich?: { von: number; bis: number }) => string;
  /** Move it on this plan (its place there counts as confirmed), or rename it on every plan. */
  updateSteigepunkt: (pageId: string, id: string, patch: { positionMm?: { x: number; y: number }; name?: string }, continuing?: boolean) => void;
  /** Off this plan, or off every plan when no page is given. */
  removeSteigepunkt: (id: string, pageId?: string) => void;
  /** The storeys the point reaches: added where it is missing, taken off plans outside. */
  setSteigepunktBereich: (pageId: string, id: string, bereich: { von: number; bis: number }) => void;
  /** "Show on the floor plan" from a Verteiler or a connection: the cables the floor plan
   *  page selects when it opens. Not saved. */
  kabelFokus: { pageId: string; ids: string[] } | null;
  setKabelFokus: (fokus: { pageId: string; ids: string[] } | null) => void;
  /** Keep a measurement as a dimension line. Null when both points are the same spot. */
  addFloorplanDimension: (pageId: string, dim: Omit<FloorplanDimension, "id">) => string | null;
  removeFloorplanDimension: (pageId: string, dimensionId: string) => void;
  updateFloorplanHeatmap: (pageId: string, patch: Partial<FloorplanHeatmap>) => void;
  /** Settings of the loudspeaker level map (SPEC-lautsprecher-pegel.md). */
  updateFloorplanSplMap: (pageId: string, patch: Partial<FloorplanSplMap>) => void;
  /** A Simulationsplan for a floorplan (SPEC-lautsprecher-pegel.md): a plan of its own for
   *  the level map that reads building and loudspeakers from the floorplan. Returns its id,
   *  or "" when `sourcePageId` is no floorplan. */
  addSimulationPage: (sourcePageId: string) => string;
  /** View and section of a Simulationsplan. */
  updateFloorplanSimulation: (pageId: string, patch: Partial<FloorplanSimulation>) => void;
  /** Save how the given loudspeakers stand now as a snapshot of the Simulationsplan. */
  saveSimulationSnapshot: (pageId: string, symbolIds: string[], name?: string) => string;
  /** Put the loudspeakers back as a snapshot has them — on the floorplan, one undo step. */
  applySimulationSnapshot: (pageId: string, snapshotId: string) => void;
  renameSimulationSnapshot: (pageId: string, snapshotId: string, name: string) => void;
  removeSimulationSnapshot: (pageId: string, snapshotId: string) => void;
  /** Listening areas the level map is evaluated in. Ids are unique within their plan. */
  addFloorplanListeningArea: (pageId: string, area: Omit<FloorplanListeningArea, "id">) => string;
  updateFloorplanListeningArea: (pageId: string, areaId: string, patch: Partial<Omit<FloorplanListeningArea, "id">>) => void;
  removeFloorplanListeningArea: (pageId: string, areaId: string) => void;
  /** Measuring points of a Simulationsplan's level map. */
  addFloorplanSplProbe: (pageId: string, probe: Omit<FloorplanSplProbe, "id">) => string;
  updateFloorplanSplProbe: (pageId: string, probeId: string, patch: Partial<Omit<FloorplanSplProbe, "id">>) => void;
  removeFloorplanSplProbe: (pageId: string, probeId: string) => void;
  /** Move a rack (and all its placements + accessories) from one rack-elevation page to another. */
  moveRackToPage: (srcPageId: string, rackId: string, dstPageId: string) => void;

  // Local file handle (File System Access API — Chromium only, not persisted)
  fileHandle: FileSystemFileHandle | null;
  setFileHandle: (handle: FileSystemFileHandle | null) => void;
  // Adopt a local file as the current document: switch the editing session to
  // `handle`, rename the schematic to the file's name, and detach any cloud
  // association so subsequent saves target this file. Used by Save, Save As and
  // Open so the session (and the window title) always follows the active file. (#174)
  adoptLocalFile: (handle: FileSystemFileHandle) => void;

  // Online / offline state
  isOnline: boolean;
  setIsOnline: (online: boolean) => void;

  // Toasts
  toasts: Toast[];
  addToast: (message: string, type: Toast["type"], durationMs?: number) => void;
  removeToast: (id: string) => void;

  // Persistence
  saveToLocalStorage: () => void;
  /** Reconcile stored underlay source files with what the open project references. */
  pruneUnderlaySources: () => void;
  /** Re-arm autosave after a confirmed successful write (#240). */
  resumeAutosave: () => void;
  loadFromLocalStorage: () => boolean;
  exportToJSON: () => SchematicFile;
  /** exportToJSON plus the floorplan underlays' source files, for a save to a file. Async
   *  because the sources live in IndexedDB. Cloud saves keep using exportToJSON: that path
   *  has a 10 MB ceiling one architect's PDF would blow on its own. */
  exportToJSONWithSources: () => Promise<SchematicFile>;
  /** `keep` (versions only, see replaceContent): fields that stay as they are instead of the
   *  usual reset of a fresh load — the Odoo link, its load sequence, the name. */
  importFromJSON: (data: SchematicFile, keep?: ContentKeep) => void;
  /**
   * Put another state of the same drawing in place — a version from Odoo
   * (SPEC-zeichnung-versionen.md). Runs the same migrations as opening, but keeps the Odoo link,
   * the lock (the link never changes, so nothing lets go of it), the name and the load sequence,
   * and is one step for ⌘Z: undo brings back the content as it was before.
   */
  replaceContent: (data: SchematicFile) => void;
  /**
   * Called by big actions right before they change the drawing, with what they are about to do
   * ("Anordnen", "Seite löschen" …). The FACE build hooks a version point in here (see
   * drawingVersions.ts); elsewhere it does nothing. Never throws, never waits.
   */
  beforeBigAction: (action: string) => void;
  importCsvData: (newNodes: SchematicNode[], newEdges: ConnectionEdge[]) => void;
  newSchematic: (templateData?: SchematicFile) => void;
  setSchematicName: (name: string) => void;
}

let nodeIdCounter = 0;
function nextNodeId(): string {
  return `device-${++nodeIdCounter}`;
}

let edgeIdCounter = 0;
function nextEdgeId(existingEdges: Iterable<Pick<ConnectionEdge, "id">> = []): string {
  const usedIds = Array.from(existingEdges, (edge) => edge.id);
  const allocated = allocateEdgeId(usedIds, edgeIdCounter);
  edgeIdCounter = allocated.counter;
  return allocated.id;
}

function ensureUniqueEdgeIds(edges: ConnectionEdge[]): ConnectionEdge[] {
  const result = uniquifyEdgeIds(edges, edgeIdCounter);
  edgeIdCounter = result.counter;
  return result.edges as ConnectionEdge[];
}

let roomIdCounter = 0;
function nextRoomId(): string {
  return `room-${++roomIdCounter}`;
}

let noteIdCounter = 0;
function nextNoteId(): string {
  return `note-${++noteIdCounter}`;
}

let rackPageIdCounter = 0;
function nextRackPageId(): string {
  return `rackpage-${++rackPageIdCounter}`;
}

let floorplanPageIdCounter = 0;
function nextFloorplanPageId(): string {
  return `floorplan-${++floorplanPageIdCounter}`;
}

let verteilerPageIdCounter = 0;
function nextVerteilerPageId(): string {
  return `verteiler-${++verteilerPageIdCounter}`;
}

let floorplanGroupIdCounter = 0;
function nextFloorplanGroupId(): string {
  return `fpgroup-${++floorplanGroupIdCounter}`;
}

let floorplanSymbolIdCounter = 0;
/** Load specs for the line calculation: the device's own values, else its template's. */
/** `nodes` with one amplifier channel's setting patched; the same array when nothing changes. */
function withAmpChannel(nodes: SchematicNode[], nodeId: string, portId: string, patch: Partial<AmpChannelSetting>): SchematicNode[] {
  let changed = false;
  const next = nodes.map((n) => {
    if (n.id !== nodeId || n.type !== "device") return n;
    const data = n.data as DeviceData;
    // A bridge is the pair's: set or cleared on one channel, the other one follows — and a
    // pair is bridged in Lo-Z, so bridging takes its other half there too.
    const partner = "bridged" in patch ? bridgePartnerPortId(data, portId) : undefined;
    const patches: [string, Partial<AmpChannelSetting>][] = [[portId, patch]];
    const partnerMode = partner ? data.ampChannels?.[partner]?.mode : undefined;
    if (partner) {
      patches.push([partner, !patch.bridged ? { bridged: undefined }
        : partnerMode && partnerMode !== "lo-z" ? { bridged: true, mode: "lo-z", tapW: undefined } : { bridged: true }]);
    }
    const ampChannels = { ...(data.ampChannels ?? {}) };
    let touched = false;
    for (const [id, p] of patches) {
      const setting: AmpChannelSetting = { ...(ampChannels[id] ?? {}), ...p };
      for (const k of Object.keys(setting) as (keyof AmpChannelSetting)[]) if (setting[k] === undefined || setting[k] === false) delete setting[k];
      if (JSON.stringify(setting) === JSON.stringify(ampChannels[id] ?? {})) continue;
      touched = true;
      if (Object.keys(setting).length > 0) ampChannels[id] = setting;
      else delete ampChannels[id];
    }
    if (!touched) return n;
    changed = true;
    return { ...n, data: { ...data, ampChannels: Object.keys(ampChannels).length > 0 ? ampChannels : undefined } } as SchematicNode;
  });
  return changed ? next : nodes;
}

export function loadSpecLookup(state: Pick<SchematicState, "customTemplates">): LoadSpecLookup {
  const tpl = (node: SchematicNode) => {
    const data = node.data as DeviceData;
    return data.templateId ? getTemplateById(data.templateId, state.customTemplates) : undefined;
  };
  return {
    speakerSpecFor: (node) => (node.data as DeviceData).speakerLoad ?? tpl(node)?.speakerLoad,
    ampSpecFor: (node) => (node.data as DeviceData).ampLoad ?? tpl(node)?.ampLoad,
  };
}

/**
 * Finds the loudspeaker behind a symbol, for the Simulationsplan and its level map:
 * whether it is one, its acoustic data (own, template's, or the maker's file), its load
 * data and how its plan symbol lies.
 *
 * "Is a loudspeaker" is asked generously, because plans are drawn in more than one way:
 * the device's type or load data; a symbol without a device whose layer stands for a
 * loudspeaker model; a layer numbered per amplifier line; and, last, the name of the
 * device or the layer. A loudspeaker that is missed does not show on the simulation at
 * all, which is worse than one too many shown without data.
 */
export function speakerDeviceLookup(
  state: Pick<SchematicState, "customTemplates" | "nodes"> & { pages?: readonly SchematicPage[] },
): SpeakerResolver {
  const byId = new Map(state.nodes.map((n) => [n.id, n]));
  const groups = new Map<string, FloorplanSymbolGroup>();
  for (const page of state.pages ?? []) {
    if (page.type === "floorplan") for (const g of page.groups) groups.set(g.id, g);
  }
  const speakerTemplate = (t: DeviceTemplate | undefined) =>
    Boolean(t && (t.deviceType === "speaker" || t.deviceType === "subwoofer" || t.speakerLoad || t.speakerAcoustics));
  const resolver: SpeakerResolver = (deviceNodeId, symbol) => {
    const node = deviceNodeId ? byId.get(deviceNodeId) : undefined;
    const data = node && node.type === "device" ? (node.data as DeviceData) : undefined;
    const group = symbol ? groups.get(symbol.groupId) : undefined;
    const template =
      (data?.templateId ? getTemplateById(data.templateId, state.customTemplates) : undefined) ??
      (group?.templateId ? getTemplateById(group.templateId, state.customTemplates) : undefined);
    if (!data && !group) return undefined;
    const acoustics = speakerAcousticsFor(data, template);
    const isSpeaker =
      isSpeakerDevice(data) ||
      speakerTemplate(template) ||
      Boolean(acoustics) ||
      group?.numbering === "line" ||
      namedLikeSpeaker(data?.deviceType, data?.category, data?.label, template?.category, group?.label, group?.description);
    return {
      isSpeaker,
      acoustics,
      brand: acousticsBrandOf(template?.manufacturer ?? data?.manufacturer),
      load: data?.speakerLoad ?? template?.speakerLoad,
      planSymbol: data?.planSymbol ?? template?.planSymbol ?? (group ? { shape: group.shape, footprint: group.footprint } : undefined),
    };
  };
  // A wired line is run as its amplifier channel is set.
  resolver.resolveLine = (line) => resolveLine(line, state.nodes);
  return resolver;
}

function nextFloorplanSymbolId(): string {
  return `fpsym-${++floorplanSymbolIdCounter}`;
}

let floorplanNoteIdCounter = 0;
function nextFloorplanNoteId(): string {
  return `fpnote-${++floorplanNoteIdCounter}`;
}

let floorplanMaskIdCounter = 0;
function nextFloorplanMaskId(): string {
  return `fpmask-${++floorplanMaskIdCounter}`;
}

let floorplanCoverageIdCounter = 0;
function nextFloorplanCoverageId(): string {
  return `fpcov-${++floorplanCoverageIdCounter}`;
}
let floorplanProjectionIdCounter = 0;
function nextFloorplanProjectionId(): string {
  return `fpproj-${++floorplanProjectionIdCounter}`;
}

let floorplanWallIdCounter = 0;
function nextFloorplanWallId(): string {
  return `fpwall-${++floorplanWallIdCounter}`;
}

let floorplanCableIdCounter = 0;
function nextFloorplanCableId(): string {
  return `fpcable-${++floorplanCableIdCounter}`;
}
let floorplanTrasseIdCounter = 0;
function nextFloorplanTrasseId(): string {
  return `fptrasse-${++floorplanTrasseIdCounter}`;
}

let floorplanStructureIdCounter = 0;
function nextFloorplanStructureId(): string {
  return `fpstruct-${++floorplanStructureIdCounter}`;
}

let floorplanDimensionIdCounter = 0;
function nextFloorplanDimensionId(): string {
  return `fpdim-${++floorplanDimensionIdCounter}`;
}

let rackIdCounter = 0;
function nextRackId(): string {
  return `rack-${++rackIdCounter}`;
}

let placementIdCounter = 0;
function nextPlacementId(): string {
  return `rp-${++placementIdCounter}`;
}

let accessoryIdCounter = 0;
function nextAccessoryId(): string {
  return `ra-${++accessoryIdCounter}`;
}

let printSheetIdCounter = 0;
function nextPrintSheetId(): string {
  return `printsheet-${++printSheetIdCounter}`;
}

let viewportIdCounter = 0;
function nextViewportId(): string {
  return `viewport-${++viewportIdCounter}`;
}

/** Apply fn to the rack-elevation page with the given id; leave other pages untouched. */
function mapElevationPage(pages: SchematicPage[], pageId: string, fn: (p: RackElevationPage) => RackElevationPage): SchematicPage[] {
  return pages.map((p) => (p.id === pageId && p.type === "rack-elevation") ? fn(p) : p);
}

function mapFloorplanPage(pages: SchematicPage[], pageId: string, fn: (p: FloorplanPage) => FloorplanPage): SchematicPage[] {
  return pages.map((p) => (p.id === pageId && p.type === "floorplan") ? fn(p) : p);
}

/**
 * Apply one Verteiler edit as one undo step. The edit runs first: when it throws (a
 * VerteilerFehler), nothing is pushed and nothing changes.
 */
function applyVerteiler(
  get: () => SchematicState,
  set: (partial: Partial<SchematicState>) => void,
  pageId: string,
  fn: (p: VerteilerPage) => VerteilerPage,
): void {
  const state = get();
  const page = state.pages.find((p): p is VerteilerPage => p.id === pageId && p.type === "verteiler");
  if (!page) return;
  const next = fn(page);
  if (next === page) return;
  pushUndo({ nodes: state.nodes, edges: state.edges });
  set({ pages: state.pages.map((p) => (p.id === pageId ? next : p)), undoSize: undoStack.length, redoSize: 0 });
  get().saveToLocalStorage();
}

/** Remove patch hops that reference deleted panel nodes. Segment overrides are dropped
 *  alongside (their indices shift when the hop list changes). */
function stripDeadHops(edges: ConnectionEdge[], deadNodeIds: Set<string>): ConnectionEdge[] {
  if (deadNodeIds.size === 0) return edges;
  return edges.map((e) => {
    const hops = e.data?.patchHops;
    if (!hops?.length || !hops.some((h) => deadNodeIds.has(h.panelNodeId))) return e;
    const kept = hops.filter((h) => !deadNodeIds.has(h.panelNodeId));
    const data = { ...e.data! };
    if (kept.length) data.patchHops = kept;
    else delete (data as Record<string, unknown>).patchHops;
    delete (data as Record<string, unknown>).patchSegments;
    return { ...e, data };
  });
}

/** Sync rack-related counters from pages data. */
function syncRackCounters(pages: SchematicPage[]) {
  for (const page of pages) {
    const pm = page.id.match(/^rackpage-(\d+)$/);
    if (pm) rackPageIdCounter = Math.max(rackPageIdCounter, Number(pm[1]));
    if (page.type === "print-sheet") {
      // The print-sheet id counter must advance for EVERY print sheet, even one
      // with no viewports: a new sheet is created with `viewports: []`, so nesting
      // this bump inside the viewport loop below left plain sheets unable to
      // advance the counter on reload — the next new sheet then reused the id.
      const sm = page.id.match(/^printsheet-(\d+)$/);
      if (sm) printSheetIdCounter = Math.max(printSheetIdCounter, Number(sm[1]));
      // Arrays default to [] — an older/partial page missing these would throw
      // "not iterable" here, AFTER importFromJSON already loaded the schematic,
      // surfacing to callers as a false "Invalid schematic file." (#176)
      for (const vp of page.viewports ?? []) {
        const vm = vp.id.match(/^viewport-(\d+)$/);
        if (vm) viewportIdCounter = Math.max(viewportIdCounter, Number(vm[1]));
      }
      continue;
    }
    if (page.type === "patch-panel") continue;
    if (page.type === "verteiler") {
      // Element, Abgang and Notiz ids are per page (src/verteiler/model.ts), so only the
      // page id has a counter here.
      const vm = page.id.match(/^verteiler-(\d+)$/);
      if (vm) verteilerPageIdCounter = Math.max(verteilerPageIdCounter, Number(vm[1]));
      continue;
    }
    if (page.type === "floorplan") {
      const fm = page.id.match(/^floorplan-(\d+)$/);
      if (fm) floorplanPageIdCounter = Math.max(floorplanPageIdCounter, Number(fm[1]));
      for (const g of page.groups ?? []) {
        const gm = g.id.match(/^fpgroup-(\d+)$/);
        if (gm) floorplanGroupIdCounter = Math.max(floorplanGroupIdCounter, Number(gm[1]));
      }
      for (const sym of page.symbols ?? []) {
        const sm2 = sym.id.match(/^fpsym-(\d+)$/);
        if (sm2) floorplanSymbolIdCounter = Math.max(floorplanSymbolIdCounter, Number(sm2[1]));
      }
      for (const note of page.notes ?? []) {
        const nm2 = note.id.match(/^fpnote-(\d+)$/);
        if (nm2) floorplanNoteIdCounter = Math.max(floorplanNoteIdCounter, Number(nm2[1]));
      }
      for (const mask of page.masks ?? []) {
        const mm2 = mask.id.match(/^fpmask-(\d+)$/);
        if (mm2) floorplanMaskIdCounter = Math.max(floorplanMaskIdCounter, Number(mm2[1]));
      }
      for (const projection of page.projections ?? []) {
        const pm = projection.id.match(/^fpproj-(\d+)$/);
        if (pm) floorplanProjectionIdCounter = Math.max(floorplanProjectionIdCounter, Number(pm[1]));
      }
      for (const coverage of page.coverages ?? []) {
        const cm2 = coverage.id.match(/^fpcov-(\d+)$/);
        if (cm2) floorplanCoverageIdCounter = Math.max(floorplanCoverageIdCounter, Number(cm2[1]));
      }
      for (const wall of page.walls ?? []) {
        const wm2 = wall.id.match(/^fpwall-(\d+)$/);
        if (wm2) floorplanWallIdCounter = Math.max(floorplanWallIdCounter, Number(wm2[1]));
      }
      for (const st of page.structures ?? []) {
        const sm3 = st.id.match(/^fpstruct-(\d+)$/);
        if (sm3) floorplanStructureIdCounter = Math.max(floorplanStructureIdCounter, Number(sm3[1]));
      }
      for (const c of page.cables ?? []) {
        const m = c.id.match(/^fpcable-(\d+)$/);
        if (m) floorplanCableIdCounter = Math.max(floorplanCableIdCounter, Number(m[1]));
      }
      for (const tr of page.trassen ?? []) {
        const m = tr.id.match(/^fptrasse-(\d+)$/);
        if (m) floorplanTrasseIdCounter = Math.max(floorplanTrasseIdCounter, Number(m[1]));
      }
      for (const dim of page.dimensions ?? []) {
        const dm2 = dim.id.match(/^fpdim-(\d+)$/);
        if (dm2) floorplanDimensionIdCounter = Math.max(floorplanDimensionIdCounter, Number(dm2[1]));
      }
      continue;
    }
    for (const rack of page.racks ?? []) {
      const rm = rack.id.match(/^rack-(\d+)$/);
      if (rm) rackIdCounter = Math.max(rackIdCounter, Number(rm[1]));
    }
    for (const p of page.placements ?? []) {
      const pm2 = p.id.match(/^rp-(\d+)$/);
      if (pm2) placementIdCounter = Math.max(placementIdCounter, Number(pm2[1]));
    }
    for (const a of page.accessories ?? []) {
      const am = a.id.match(/^ra-(\d+)$/);
      if (am) accessoryIdCounter = Math.max(accessoryIdCounter, Number(am[1]));
    }
  }
}

/** Sync counters so new IDs never collide with existing ones. */
function syncCounters(nodes: SchematicNode[], edges: ConnectionEdge[]) {
  for (const n of nodes) {
    const dm = n.id.match(/^device-(\d+)$/);
    if (dm) nodeIdCounter = Math.max(nodeIdCounter, Number(dm[1]));
    const rm = n.id.match(/^room-(\d+)$/);
    if (rm) roomIdCounter = Math.max(roomIdCounter, Number(rm[1]));
    const nm = n.id.match(/^note-(\d+)$/);
    if (nm) noteIdCounter = Math.max(noteIdCounter, Number(nm[1]));
  }
  for (const e of edges) {
    edgeIdCounter = maxEdgeCounterFromIds([e.id], edgeIdCounter);
  }
}

let clipboard: Clipboard | null = null;
const PASTE_GAP = 20;

// Undo/redo history
interface Snapshot {
  nodes: SchematicNode[];
  edges: ConnectionEdge[];
  pages: SchematicPage[];
  bundles: Record<string, BundleMeta>;
  autoRoute?: boolean;
  /** The VLAN table travels with nodes: ports point into it by key. */
  netzwerk?: NetzwerkEinstellungen;
}
const MAX_HISTORY = 50;
const undoStack: Snapshot[] = [];
const redoStack: Snapshot[] = [];

/** If set, the next pushUndo call uses this instead of the passed snapshot. */
let pendingUndoSnapshot: Snapshot | null = null;

/** The undo entry `createAndEditDevice` pushed for its provisional device — the state to
 *  return to if the device is discarded unapplied (see discardProvisionalDevice). */
let provisionalUndoMark: { nodeId: string; entry: Snapshot } | null = null;

/**
 * While set, pushUndo only counts the call instead of recording it — runAsSingleUndoStep
 * pushes one entry for the whole batch itself. Counting rather than dropping silently is
 * what tells the batch whether anything actually changed the schematic.
 */
let suppressedUndoPushes: { count: number } | null = null;

/** Same idea for saveToLocalStorage: a bulk loop saves once at the end, not per step. */
let deferredSave: { pending: boolean } | null = null;

/**
 * A drag on a floor plan: every pointer move changes the plan, but the whole drag is one
 * undo step and one save. Without this each move cloned every page for undo and wrote the
 * whole project — underlay rasters of several MB included — which made moving a symbol lag
 * (Jean-Luc, 15.12.). The first pushUndo of the gesture is taken, the rest are dropped;
 * saves wait for its end. Any pointerup, pointercancel or blur ends it, so it cannot stay on.
 */
let geste: { undo: boolean; save: boolean } | null = null;
export function beginGesture() {
  if (geste) return;
  geste = { undo: false, save: false };
  if (typeof window !== "undefined") {
    const ende = () => {
      window.removeEventListener("pointerup", ende, true);
      window.removeEventListener("pointercancel", ende, true);
      window.removeEventListener("blur", ende);
      endGesture();
    };
    window.addEventListener("pointerup", ende, true);
    window.addEventListener("pointercancel", ende, true);
    window.addEventListener("blur", ende);
  }
}
export function endGesture() {
  const g = geste;
  geste = null;
  if (g?.save) useSchematicStore.getState().saveToLocalStorage();
}

/**
 * Trailing-debounce autosave for the paths that fire every pointer-move frame —
 * node drags, marquee sweeps, NodeResizer gestures, print-sheet viewport drags.
 * Serializing the whole schematic on each frame thrashed RAM on ~100-object
 * selections (#384). A trailing debounce needs no per-gesture end signal, so it
 * also covers gestures that never send one (an aborted touch drag emits no
 * dragging=false batch). Discrete actions keep calling saveToLocalStorage
 * directly; the pagehide/hidden flush below covers a close straight after a
 * gesture.
 */
const AUTOSAVE_DEBOUNCE_MS = 250;
let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleAutosave() {
  if (autosaveTimer !== null) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    useSchematicStore.getState().saveToLocalStorage();
  }, AUTOSAVE_DEBOUNCE_MS);
}
/** Exported as a test seam — production callers are the pagehide/hidden listeners below. */
export function flushAutosave() {
  if (autosaveTimer === null) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = null;
  useSchematicStore.getState().saveToLocalStorage();
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushAutosave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushAutosave();
  });
}

/** Edge ID being reconnected — excluded from isValidConnection duplicate checks. */
let _reconnectingEdgeId: string | null = null;
export function setReconnectingEdgeId(id: string | null) {
  _reconnectingEdgeId = id;
}

/** What replaceContent keeps across the load (see importFromJSON's `keep`). */
export type ContentKeep = Pick<
  SchematicState,
  "odooDrawing" | "cloudSchematicId" | "cloudSavedAt" | "fileHandle" | "loadSeq" | "schematicName"
>;

/** The FACE build's version point before big actions (drawingVersions.ts); null elsewhere. */
let bigActionHook: ((action: string) => void) | null = null;
export function setBigActionHook(hook: ((action: string) => void) | null): void {
  bigActionHook = hook;
}

function pushUndo(partial: { nodes: SchematicNode[]; edges: ConnectionEdge[]; autoRoute?: boolean }) {
  if (suppressedUndoPushes) {
    suppressedUndoPushes.count++;
    return;
  }
  if (geste) {
    if (geste.undo) return;
    geste.undo = true;
  }
  const liveState = useSchematicStore?.getState?.();
  const pages = liveState?.pages ?? [];
  const bundles = liveState?.bundles ?? {};
  const snapshot: Snapshot = { ...partial, pages, bundles, netzwerk: liveState?.netzwerk };
  undoStack.push(structuredClone(pendingUndoSnapshot ?? snapshot));
  pendingUndoSnapshot = null;
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0; // clear redo on new action
  // Sync reactive counters so undo/redo buttons stay in sync
  useSchematicStore.setState({ undoSize: undoStack.length, redoSize: 0 });
}

/**
 * Hand a just-drawn connection to the same conversion the right-click ▸ Stub Connection
 * action runs, when the schematic's default says new connections arrive stubbed (#353).
 * Returns true when the conversion ran — it saves on its way out, so the caller skips
 * its own save.
 *
 * convertEdgeToStubs pushes an undo entry off the just-wired state; that entry is
 * dropped so one undo takes the whole gesture back to before the connection existed
 * rather than leaving a bare wire behind. Whether it pushed is decided by the top of
 * the stack changing identity, NOT by its length: pushUndo caps the history by pushing
 * and then shifting, so a stack already at MAX_HISTORY comes back the same length it
 * went in and a length comparison would silently stop popping.
 */
function applyDefaultConnectionType(edgeId: string): boolean {
  const store = useSchematicStore.getState();
  if (store.defaultConnectionType !== "stub") return false;
  const topBefore = undoStack[undoStack.length - 1];
  store.convertEdgeToStubs(edgeId);
  if (undoStack[undoStack.length - 1] === topBefore) return false;
  undoFailedPush();
  useSchematicStore.setState({ undoSize: undoStack.length });
  return true;
}

/**
 * Toast a heads-up for every exclusive port group (#414) that the connections added since
 * `edgesBefore` pushed to two or more connected ports. Advisory only — the connection stays.
 */
function warnNewExclusiveConflicts(edgesBefore: readonly ConnectionEdge[]): void {
  const store = useSchematicStore.getState();
  for (const c of newExclusiveConflicts(store.nodes, edgesBefore, store.edges)) {
    store.addToast(exclusiveConflictMessage(c.deviceLabel, c.conflict), "info", 8000);
  }
}

/** One stable label-case transform per mode, so "did the display change?" is a cheap
 *  identity check inside reanchorWidthChanges. */
const labelDisplayByMode = new Map<LabelCaseMode, (s: string) => string>();
function labelDisplay(mode: LabelCaseMode): (s: string) => string {
  let fn = labelDisplayByMode.get(mode);
  if (!fn) {
    fn = (s: string) => transformLabel(s, mode);
    labelDisplayByMode.set(mode, fn);
  }
  return fn;
}

/**
 * Keep right-side stub tags and manual waypoints attached when an action changed a
 * fit-width device's width (#418). Every store action that can change a device's label
 * set (ports, hidden ports, port labels, label case) calls this once, after its own
 * updates and before saving, with the nodes it started from — so the re-anchor lands in
 * the same undo step as the change. Unflagged devices are always 144 px and never move;
 * when nothing moved this is a no-op.
 *
 * `labelCaseBefore` is only for setLabelCase, whose change is the transform itself.
 */
function settleFitWidthChanges(prevNodes: readonly SchematicNode[], labelCaseBefore?: LabelCaseMode): void {
  const store = useSchematicStore.getState();
  const r = reanchorWidthChanges(prevNodes, store.nodes, store.edges, {
    displayBefore: labelDisplay(labelCaseBefore ?? store.labelCase),
    displayAfter: labelDisplay(store.labelCase),
  });
  if (r.nodes === store.nodes && r.edges === store.edges) return;
  useSchematicStore.setState({
    edges: r.edges,
    nodes: r.edges === store.edges ? r.nodes : reconcileWaypointNodes(r.nodes, r.edges),
  });
  const cleared = r.clearedRouteEdgeIds.length;
  if (cleared > 0) {
    store.addToast(
      cleared === 1
        ? t("Reset the manual route on 1 connection that the new device width would have folded back")
        : t("Reset the manual route on {n} connections that the new device width would have folded back", { n: cleared }),
      "info",
    );
  }
}

/**
 * Unwind a pushUndo() that turned out to precede a failure, so the failed action leaves no
 * undo entry behind (#365).
 *
 * A bare `undoStack.pop()` at the call site assumes the preceding pushUndo actually pushed —
 * true outside a batch, but inside a suppressed runAsSingleUndoStep batch pushUndo only
 * incremented the suppression counter and touched neither stack. Popping the real stack there
 * would destroy an unrelated pre-batch entry instead of the (never-pushed) suppressed one, so
 * this routes the unwind through whichever bookkeeping the matching pushUndo actually did.
 *
 * The dev-mode checks assert the invariant a corrupting pop would have violated: pops never
 * outnumber pushes, in the live suppression counter or on the real stack.
 */
function undoFailedPush(): void {
  if (suppressedUndoPushes) {
    if (import.meta.env.DEV && suppressedUndoPushes.count <= 0) {
      throw new Error(
        "undoFailedPush: popped more times than pushed in the current suppressed undo batch",
      );
    }
    suppressedUndoPushes.count = Math.max(0, suppressedUndoPushes.count - 1);
    return;
  }
  if (import.meta.env.DEV && undoStack.length === 0) {
    throw new Error("undoFailedPush: popped an empty undo stack");
  }
  undoStack.pop();
}

/**
 * Run a single-connection action across many connections and leave ONE undo entry, so a
 * bulk gesture comes back in a single Ctrl+Z (#349).
 *
 * The inner calls' pushes are suppressed outright rather than pushed and popped back off:
 * pushUndo caps the history by pushing and then shifting, so throwaway pushes would still
 * evict real entries off the BOTTOM of the stack — and a batch larger than MAX_HISTORY
 * would evict its own pre-loop snapshot, leaving the whole bulk action un-undoable. The
 * one entry the batch does push carries pages and bundles too, which matters because
 * stubbing a bundled member can dissolve its bundle.
 *
 * Saves are deferred the same way, so a 100-connection bulk serializes the document once.
 */
function runAsSingleUndoStep(ids: string[], apply: (id: string) => void) {
  if (ids.length === 0) return;
  const state = useSchematicStore.getState();
  const before: Snapshot = structuredClone({
    nodes: state.nodes,
    edges: state.edges,
    pages: state.pages,
    bundles: state.bundles,
  });
  const previousPending = pendingUndoSnapshot;
  // Restore, don't reset: a batch nested inside another suppressed batch must hand the outer
  // batch its own suppression and deferred save back (#370).
  const previousSuppressed = suppressedUndoPushes;
  const previousDeferredSave = deferredSave;
  const suppressed = { count: 0 };
  const save = { pending: false };
  suppressedUndoPushes = suppressed;
  deferredSave = save;
  try {
    for (const id of ids) apply(id);
  } finally {
    suppressedUndoPushes = previousSuppressed;
    deferredSave = previousDeferredSave;
  }
  // Every action bailed without changing anything — no undo entry, nothing to save.
  if (suppressed.count === 0) return;
  pendingUndoSnapshot = before;
  pushUndo({ nodes: before.nodes, edges: before.edges });
  pendingUndoSnapshot = previousPending; // pushUndo cleared it; hand any outer gesture its own back
  if (save.pending) useSchematicStore.getState().saveToLocalStorage();
}

/**
 * Test-only seam (#365): exposes the bulk-undo suppression machinery — runAsSingleUndoStep
 * and its matching failure-unwind helper — so tests can drive a per-item action that pushes
 * and then fails mid-batch, the exact shape that used to spring the bare-pop trap, without
 * waiting for a real bulk action to grow one. Not read by any UI path.
 */
export const __undoBatchInternalsForTest = { runAsSingleUndoStep, undoFailedPush };

// ── Async routing (Web Worker) plumbing ──────────────────────────────────
// recomputeRoutes posts a seq-tagged request to the routing worker and stashes the main-thread-only
// context (virtual-edge remap + adapter visibility) here; applyRoutingResult consumes it when the
// matching result returns. Coalescing in routingClient means only the newest request actually runs,
// so we discard any result whose seq isn't the latest we posted.
let routeSeq = 0;
let routingHandlerRegistered = false;
interface RouteApplyCtx {
  seq: number;
  virtualEdgeSources: Map<string, { primaryEdgeId: string; secondaryEdgeId: string; adapterNodeId: string }>;
  hiddenAdapterNodeIds: Set<string>;
  hiddenVirtualEdgeIds: Set<string>;
  virtualEdgeGradients: Record<string, { sourceColor: string; targetColor: string }>;
}
let pendingRouteCtx: RouteApplyCtx | null = null;

/**
 * Resolve which adapters are hidden and splice each one's two legs into a single
 * virtual connection drawn straight through it. Shared by BOTH route builders: the A*
 * path (recomputeRoutes) and the auto-route-off path (computeSimpleRoutes). The hidden
 * set used to be published only by the A* result, so with auto-route off — or after a
 * large schematic tripped the routing budget — no adapter ever hid, while both context
 * menus already labelled it as hidden: "Show Adapter" on a drawn adapter, and "Hide
 * Adapter" doing nothing (#425).
 *
 * `allEdges` decides which adapters can hide at all (a leg on each side, counted on
 * the complete edge list); `routeEdges` is what the builder draws (the A* path filters
 * hidden signal types out of it) and is what gets spliced.
 *
 * `carryPrimaryLegData` copies the inbound leg's bundle membership and hand-placed
 * waypoints onto the spliced connection. The merged line IS the inbound leg as far as
 * the UI is concerned — bundling, path handles and segment drags all write that leg —
 * so the auto-route-off builder, which draws exactly what it is handed, must see them:
 * without the bundleId a 2-member bundle loses its other member's route, and without
 * the waypoints a hidden run frozen by "keep routes" ignores its own handles. The A*
 * path does not opt in: what it receives is unchanged.
 */
function spliceHiddenAdapters(
  nodes: SchematicNode[],
  allEdges: ConnectionEdge[],
  routeEdges: ConnectionEdge[],
  hideAdapters: boolean,
  carryPrimaryLegData = false,
): Omit<RouteApplyCtx, "seq"> & { edges: ConnectionEdge[] } {
  const hiddenAdapterNodeIds = resolveHiddenAdapterIds(nodes, hideAdapters, allEdges);
  const hiddenVirtualEdgeIds = new Set<string>();
  const virtualEdgeGradients: Record<string, { sourceColor: string; targetColor: string }> = {};
  // Map from virtual edge ID back to the hidden partner edge ID
  const virtualEdgeSources = new Map<string, { primaryEdgeId: string; secondaryEdgeId: string; adapterNodeId: string }>();
  if (hiddenAdapterNodeIds.size === 0) {
    return { hiddenAdapterNodeIds, hiddenVirtualEdgeIds, virtualEdgeGradients, virtualEdgeSources, edges: routeEdges };
  }

  // For each hidden adapter, find its edge pair and create virtual edges
  const virtualEdges: ConnectionEdge[] = [];
  const replacedEdgeIds = new Set<string>();

  for (const adapterId of hiddenAdapterNodeIds) {
    // Find edges connected to this adapter
    const { inbound: inboundEdge, outbound: outboundEdge } = adapterLegs(adapterId, routeEdges);

    if (inboundEdge && outboundEdge) {
      // Create virtual edge: source of inbound → target of outbound
      const virtualId = `virtual-${inboundEdge.id}-${outboundEdge.id}`;
      const srcSignalType = inboundEdge.data?.signalType ?? "custom";
      const tgtSignalType = outboundEdge.data?.signalType ?? "custom";

      virtualEdges.push({
        id: virtualId,
        source: inboundEdge.source,
        target: outboundEdge.target,
        sourceHandle: inboundEdge.sourceHandle,
        targetHandle: outboundEdge.targetHandle,
        data: {
          signalType: srcSignalType as SignalType,
          ...(carryPrimaryLegData && inboundEdge.data?.bundleId ? { bundleId: inboundEdge.data.bundleId } : {}),
          ...(carryPrimaryLegData && inboundEdge.data?.manualWaypoints?.length
            ? { manualWaypoints: inboundEdge.data.manualWaypoints }
            : {}),
        },
        style: inboundEdge.style,
      });

      replacedEdgeIds.add(inboundEdge.id);
      replacedEdgeIds.add(outboundEdge.id);
      hiddenVirtualEdgeIds.add(outboundEdge.id);

      virtualEdgeSources.set(virtualId, {
        primaryEdgeId: inboundEdge.id,
        secondaryEdgeId: outboundEdge.id,
        adapterNodeId: adapterId,
      });

      // If signal types differ, store gradient info for the primary edge
      if (srcSignalType !== tgtSignalType) {
        virtualEdgeGradients[inboundEdge.id] = {
          sourceColor: signalCssColor(srcSignalType),
          targetColor: signalCssColor(tgtSignalType),
        };
      }
    }
  }

  // Replace real edge pairs with virtual edges for routing
  return {
    hiddenAdapterNodeIds,
    hiddenVirtualEdgeIds,
    virtualEdgeGradients,
    virtualEdgeSources,
    edges: [...routeEdges.filter((e) => !replacedEdgeIds.has(e.id)), ...virtualEdges],
  };
}

function applyRoutingResult(r: RoutingResult): void {
  // Discard stale/superseded results — only the latest posted seq's context is live.
  if (!pendingRouteCtx || r.seq !== pendingRouteCtx.seq) return;
  const ctx = pendingRouteCtx;
  const state = useSchematicStore.getState();
  // Auto-route was switched off after this request was posted — the simple (L-shape) routes are
  // already in place; drop the stale A* result rather than clobbering them.
  if (!state.autoRoute) {
    useSchematicStore.setState({ isRouting: false });
    return;
  }
  const results = r.routes;

  // Re-publish the debug artifacts (the worker computed them in its own globalThis).
  (globalThis as Record<string, unknown>).__routingReport = r.routingReport ?? undefined;

  // Map virtual edge routes (hidden adapters) back to their primary real edge IDs.
  for (const [virtualId, mapping] of ctx.virtualEdgeSources) {
    const route = results[virtualId];
    if (route) {
      results[mapping.primaryEdgeId] = { ...route, edgeId: mapping.primaryEdgeId };
      delete results[virtualId];
    }
  }

  if (r.overBudget) {
    state.addToast(t("Auto-routing disabled — schematic is too large for real-time routing"), "info");
  }

  // Normalize edge zIndex: boost line-jump-hop edges to 1, everyone else 0.
  const hopEdgeIds = new Set<string>();
  if (state.showLineJumps) {
    for (const [edgeId, routed] of Object.entries(results)) {
      if (routed.crossingPoints && routed.crossingPoints.length > 0) hopEdgeIds.add(edgeId);
    }
  }
  const updatedEdges = state.edges.map((e) =>
    hopEdgeIds.has(e.id) ? { ...e, zIndex: 1 } : { ...e, zIndex: 0 },
  );

  const syncedNodes = syncHiddenAdapterStyles(state.nodes, ctx.hiddenAdapterNodeIds);
  useSchematicStore.setState({
    routedEdges: results,
    routingDebugData: r.routingDebug ?? null,
    edges: updatedEdges,
    ...(syncedNodes !== state.nodes ? { nodes: syncedNodes } : {}),
    hiddenAdapterNodeIds: ctx.hiddenAdapterNodeIds,
    hiddenVirtualEdgeIds: ctx.hiddenVirtualEdgeIds,
    virtualEdgeGradients: ctx.virtualEdgeGradients,
    isRouting: false,
    ...(r.overBudget ? { autoRoute: false } : {}),
  });
}

// Monotonic suffix so two clone calls in the same millisecond can't produce identical port IDs.
// This happens when several devices are cloned in one synchronous tick (e.g. a multi-device paste,
// or two copies of the same slotted template — cloneCardPorts' slotId is template-local, not
// instance-unique, so it collides the same way). Resets on reload; the Date.now() prefix keeps IDs
// distinct across sessions.
let portClonePrefixSeq = 0;

function clonePorts(ports: Port[]): Port[] {
  const prefix = `p${Date.now()}-${portClonePrefixSeq++}`;
  return ports.map((p, i) => {
    const clone: Port = { ...p, id: `${prefix}-${i}` };
    // Deep clone nested objects
    if (p.capabilities) clone.capabilities = { ...p.capabilities };
    if (p.networkConfig) clone.networkConfig = { ...p.networkConfig };
    if (p.activeConfig) clone.activeConfig = { ...p.activeConfig };
    return clone;
  });
}

/** Clone ports for a card installed in a slot, namespacing IDs and setting section. */
function cloneCardPorts(ports: Port[], slotId: string, slotLabel: string): Port[] {
  const prefix = `slot-${slotId}-${Date.now()}-${portClonePrefixSeq++}`;
  return ports.map((p, i) => {
    const clone: Port = { ...p, id: `${prefix}-${i}`, section: slotLabel };
    if (p.capabilities) clone.capabilities = { ...p.capabilities };
    if (p.networkConfig) clone.networkConfig = { ...p.networkConfig };
    if (p.activeConfig) clone.activeConfig = { ...p.activeConfig };
    return clone;
  });
}

/**
 * Recursively process template slots, including sub-slots on expansion cards.
 * Returns a flat list of InstalledSlots (with parentSlotId for nesting) and
 * all ports from installed cards.
 *
 * Default cards resolve through the library AND `customTemplates`, so a user's own card
 * named as a slot's default is installed just like a library one (#421).
 *
 * At the top level, `templateSlots` may carry nested-slot overrides (`parent/child` ids,
 * written by Save as Template) — they are split off and applied when the walk reaches that
 * path, instead of being placed as extra top-level slots that collide with the sub-slots the
 * parent card re-creates (#422). Nested calls pass the overrides down explicitly.
 *
 * `missingCards` lists default cards that didn't resolve (their slot is left empty);
 * `fromTemplate` is true when the template being placed named that card itself (a chassis
 * slot or a saved override), false when it came from a card's own built-in sub-slot default.
 */
interface MissingSlotCard { slotLabel: string; cardId: string; fromTemplate: boolean }
function processTemplateSlots(
  templateSlots: SlotDefinition[],
  customTemplates: DeviceTemplate[],
  parentSlotId?: string,
  parentLabel?: string,
  inheritedOverrides?: ReadonlyMap<string, SlotDefinition>,
): { installedSlots: InstalledSlot[]; ports: Port[]; missingCards: MissingSlotCard[] } {
  const installedSlots: InstalledSlot[] = [];
  const ports: Port[] = [];
  const missingCards: MissingSlotCard[] = [];

  let slotDefs = templateSlots;
  let overrides = inheritedOverrides;
  if (!parentSlotId) {
    const split = splitSlotOverrides(templateSlots);
    slotDefs = split.topLevel;
    overrides = split.overrides;
  }

  for (const rawDef of slotDefs) {
    const fullSlotId = parentSlotId ? `${parentSlotId}/${rawDef.id}` : rawDef.id;
    const slotDef = parentSlotId ? applySlotOverride(rawDef, fullSlotId, overrides) : rawDef;
    const displayLabel = parentLabel ? `${parentLabel} > ${slotDef.label}` : slotDef.label;
    const cardTpl = slotDef.defaultCardId ? getTemplateById(slotDef.defaultCardId, customTemplates) : undefined;

    if (cardTpl) {
      const cardPorts = cloneCardPorts(cardTpl.ports, fullSlotId, displayLabel);
      ports.push(...cardPorts);

      const slot: InstalledSlot = {
        slotId: fullSlotId,
        label: slotDef.label,
        slotFamily: slotDef.slotFamily,
        ...(parentSlotId ? { parentSlotId } : {}),
        ...(slotDef.hideWhenEmpty ? { hideWhenEmpty: true } : {}),
        cardTemplateId: cardTpl.id,
        cardLabel: cardTpl.label,
        cardManufacturer: cardTpl.manufacturer,
        cardModelNumber: cardTpl.modelNumber,
        cardUnitCost: cardTpl.unitCost,
        portIds: cardPorts.map((p) => p.id),
      };
      installedSlots.push(slot);

      // Recurse into card's sub-slots (e.g. SFP cages on a network module)
      if (cardTpl.slots && cardTpl.slots.length > 0) {
        const nested = processTemplateSlots(cardTpl.slots, customTemplates, fullSlotId, displayLabel, overrides);
        installedSlots.push(...nested.installedSlots);
        ports.push(...nested.ports);
        missingCards.push(...nested.missingCards);
      }
    } else {
      if (slotDef.defaultCardId) {
        missingCards.push({
          slotLabel: displayLabel,
          cardId: slotDef.defaultCardId,
          fromTemplate: !parentSlotId || slotDef !== rawDef,
        });
      }
      installedSlots.push({
        slotId: fullSlotId,
        label: slotDef.label,
        slotFamily: slotDef.slotFamily,
        ...(parentSlotId ? { parentSlotId } : {}),
        ...(slotDef.hideWhenEmpty ? { hideWhenEmpty: true } : {}),
        portIds: [],
      });
    }
  }

  return { installedSlots, ports, missingCards };
}

/** Auto-number devices that share a baseLabel. Returns a new array if anything changed. */
function renumberNodes(nodes: SchematicNode[]): SchematicNode[] {
  // Group by baseLabel (only device nodes have this)
  const groups = new Map<string, SchematicNode[]>();
  for (const n of nodes) {
    if (n.type !== "device") continue;
    const baseLabel = (n.data as DeviceData).baseLabel;
    if (!baseLabel) continue;
    const group = groups.get(baseLabel) ?? [];
    group.push(n);
    groups.set(baseLabel, group);
  }

  // Build id→newLabel map
  const labelUpdates = new Map<string, string>();
  for (const [base, group] of groups) {
    if (group.length === 1) {
      // Only one — use base name with no number
      if (group[0].data.label !== base) {
        labelUpdates.set(group[0].id, base);
      }
    } else {
      // Multiple — number them in order of position (top-left first)
      group.sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
      group.forEach((n, i) => {
        const numbered = `${base} ${i + 1}`;
        if (n.data.label !== numbered) {
          labelUpdates.set(n.id, numbered);
        }
      });
    }
  }

  if (labelUpdates.size === 0) return nodes;
  return nodes.map((n) => {
    const newLabel = labelUpdates.get(n.id);
    return newLabel ? { ...n, data: { ...n.data, label: newLabel } } as SchematicNode : n;
  });
}

/** Is this device still wearing the name the app gave it, or did the user type one?
 *
 *  `baseLabel` is the live marker — renumberNodes owns the label while it is set and a
 *  rename clears it — but it is absent on plenty of real devices: everything saved
 *  through the device editor before #333, plus hand-authored, imported and pre-v9
 *  files that never carried one. `model` is the template name the device was placed
 *  from and no rename touches it, so a label of exactly `model`, or `${model} <n>` as
 *  renumberNodes would have written it, is still an app-assigned name.
 *
 *  Deliberately not persisted as a baseLabel backfill: writing baseLabel back would
 *  hand these devices to renumberNodes, which renames on load. Reading the fallback
 *  only where the question is asked keeps the effect inside the action the user
 *  invoked. */
export function isAutoNamedDevice(
  data: Pick<DeviceData, "label" | "baseLabel" | "model">,
): boolean {
  if (data.baseLabel) return true;
  const model = data.model;
  if (!model) return false;
  if (data.label === model) return true;
  if (!data.label.startsWith(`${model} `)) return false;
  const suffix = data.label.slice(model.length + 1);
  return suffix.length > 0 && /^\d+$/.test(suffix);
}

/** Ensure parent nodes appear before their children in the array (topological sort). */
function sortNodesParentFirst(nodes: SchematicNode[]): SchematicNode[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const result: SchematicNode[] = [];
  const visited = new Set<string>();

  function visit(n: SchematicNode) {
    if (visited.has(n.id)) return;
    // Mark on entry so a cyclic parentId chain (corrupt save) terminates
    // instead of recursing forever; ordering is unchanged for acyclic input.
    visited.add(n.id);
    if (n.parentId && nodeMap.has(n.parentId)) visit(nodeMap.get(n.parentId)!);
    result.push(n);
  }

  // Visit rooms first so all rooms precede non-room nodes
  for (const n of nodes) if (n.type === "room") visit(n);
  for (const n of nodes) if (n.type !== "room") visit(n);
  return result;
}

/** Walk parent chain to compute a node's absolute canvas position. */
function getAbsolutePosition(
  nodeId: string,
  nodeMap: Map<string, SchematicNode>,
): { x: number; y: number } {
  const n = nodeMap.get(nodeId);
  if (!n) return { x: 0, y: 0 };
  if (!n.parentId) return n.position;
  const { dx, dy } = parentOffsetFromMap(n, nodeMap);
  return { x: n.position.x + dx, y: n.position.y + dy };
}

/** True if ancestorId is an ancestor of childId (prevents circular nesting).
 *  Tolerates cyclic parentId chains from corrupt saves — a revisited id ends
 *  the walk instead of hanging. */
function isAncestorOf(
  ancestorId: string,
  childId: string,
  nodeMap: Map<string, SchematicNode>,
): boolean {
  const seen = new Set<string>();
  let cur = nodeMap.get(childId);
  while (cur?.parentId && !seen.has(cur.id)) {
    seen.add(cur.id);
    if (cur.parentId === ancestorId) return true;
    cur = nodeMap.get(cur.parentId);
  }
  return false;
}

/** Find the smallest-area room whose bounds enclose (centerX, centerY). Skips
 *  self and any descendant (for rooms being reparented). Returns undefined if
 *  no room contains the point. */
function findBestEnclosingRoom(
  candidateId: string,
  candidateIsRoom: boolean,
  centerX: number,
  centerY: number,
  nodes: SchematicNode[],
  nodeMap: Map<string, SchematicNode>,
): SchematicNode | undefined {
  let best: SchematicNode | undefined;
  let bestArea = Infinity;
  for (const n of nodes) {
    if (n.type !== "room") continue;
    if (n.id === candidateId) continue;
    if (candidateIsRoom && isAncestorOf(candidateId, n.id, nodeMap)) continue;
    const rw = n.measured?.width ?? (n.style?.width as number) ?? (n.width as number) ?? 400;
    const rh = n.measured?.height ?? (n.style?.height as number) ?? (n.height as number) ?? 300;
    const absPos = getAbsolutePosition(n.id, nodeMap);
    if (
      centerX >= absPos.x && centerX <= absPos.x + rw &&
      centerY >= absPos.y && centerY <= absPos.y + rh
    ) {
      const area = rw * rh;
      if (area < bestArea) {
        best = n;
        bestArea = area;
      }
    }
  }
  return best;
}

/** The geometric center of a node placed at `absolutePosition`, using the same
 *  measured-size fallbacks reparentNode and reparentAllDevices rely on (room
 *  400x300, device 144x48). Shared so any room-membership pre-check stays in
 *  lockstep with the reparent that follows it. */
function nodeCenterFromAbsolute(
  node: SchematicNode,
  absolutePosition: { x: number; y: number },
): { x: number; y: number } {
  const isRoom = node.type === "room";
  const w = node.measured?.width ?? (isRoom ? 400 : 144);
  const h = node.measured?.height ?? (isRoom ? 300 : 48);
  return { x: absolutePosition.x + w / 2, y: absolutePosition.y + h / 2 };
}

function getPortFromHandle(
  nodes: SchematicNode[],
  nodeId: string,
  handleId: string | null,
): Port | undefined {
  if (!handleId) return undefined;
  const node = nodes.find((n) => n.id === nodeId);
  if (!node || node.type !== "device") return undefined;
  return findPortByHandle(node.data as DeviceData, handleId);
}

/**
 * Re-route validity for ONE LEG of a stubbed connection, whose tag end is a stub-label
 * node rather than a port (#318).
 *
 * The plain rules below can't judge this: they resolve both ends to ports and a tag has
 * none, so every leg came back invalid and a drop on a perfectly good port was read as a
 * release over empty space — deleting the pair. The tag is only a stand-in for the device
 * at the far end of the logical cable, so validate what the cable really joins: the port
 * being dropped on against the port on the partner leg's device, in the leg's own
 * direction. Both legs drop out of the edge list first — they ARE this cable, so they
 * must not count against the handle-occupancy guards.
 */
function stubLegRefusal(
  nodes: SchematicNode[],
  edges: ConnectionEdge[],
  connection: Connection,
  tagId: string,
  excludeEdgeId: string | null,
): ConnectionRefusal | null {
  const broken = refuse("stub-link-broken", t("This stubbed connection's link is broken, so it can't be re-routed."));
  const tag = nodes.find((n) => n.id === tagId);
  if (!tag || tag.type !== "stub-label") return broken;
  const linkId = (tag.data as import("./types").StubLabelData).linkedConnectionId;
  if (!linkId) return broken;

  // The partner leg carries the far device. Without it the link is already half-dead
  // (reconcileStubPairs is about to drop it) and there is nothing to re-route onto.
  const partner = edges.find(
    (e) => e.data?.linkedConnectionId === linkId && e.source !== tagId && e.target !== tagId,
  );
  if (!partner) return broken;
  const partnerTagId = stubTagEndOf(partner, nodes);
  if (!partnerTagId) return broken;

  // A leg runs device → tag on the source side and tag → device on the target side, so
  // each leg's orientation names which half of the logical cable it is. The two must
  // disagree; if they don't, the pair is malformed.
  const draggedIsSourceSide = connection.target === tagId;
  const partnerIsSourceSide = partner.target === partnerTagId;
  if (draggedIsSourceSide === partnerIsSourceSide) return broken;

  const dropped = draggedIsSourceSide
    ? { node: connection.source, handle: connection.sourceHandle ?? null }
    : { node: connection.target, handle: connection.targetHandle ?? null };
  const far = partnerIsSourceSide
    ? { node: partner.source, handle: partner.sourceHandle ?? null }
    : { node: partner.target, handle: partner.targetHandle ?? null };

  const straightThrough: Connection = draggedIsSourceSide
    ? { source: dropped.node, sourceHandle: dropped.handle, target: far.node, targetHandle: far.handle }
    : { source: far.node, sourceHandle: far.handle, target: dropped.node, targetHandle: dropped.handle };

  const ownLegIds = new Set(edges.filter((e) => e.data?.linkedConnectionId === linkId).map((e) => e.id));
  if (excludeEdgeId) ownLegIds.add(excludeEdgeId);
  return connectionRefusal(nodes, edges.filter((e) => !ownLegIds.has(e.id)), straightThrough, null);
}

/** Which connect-time rule refused a connection (#439). */
export type ConnectionRefusalCode =
  | "not-a-port"
  | "stub-link-broken"
  | "same-device"
  | "connector"
  | "signal"
  | "direction"
  | "multicable"
  | "occupied";

/** A refused connection: the rule that fired, and a short sentence in AV terms saying
 *  why. It is what the ghost preview and the drop toast show the user (#439). */
export interface ConnectionRefusal {
  code: ConnectionRefusalCode;
  message: string;
}

function refuse(code: ConnectionRefusalCode, message: string): ConnectionRefusal {
  return { code, message };
}

/** `"In 1" on Mixer` — how a refusal names a port. */
function portOnDevice(nodes: SchematicNode[], nodeId: string, port: Port): string {
  const node = nodes.find((n) => n.id === nodeId);
  const device = (node?.data as DeviceData | undefined)?.label;
  return device ? t("\"{port}\" on {device}", { port: port.label, device }) : `"${port.label}"`;
}

function signalMismatch(a: SignalType, b: SignalType): ConnectionRefusal {
  return refuse("signal", t("Signal mismatch: {a} can't connect to {b}.", { a: signalLabel(a), b: signalLabel(b) }));
}

function directionRefusal(source: Port, target: Port): ConnectionRefusal {
  // Each end of the gesture keeps the role it started with, so a drag from an output
  // onto another output arrives here as output → output.
  const both = (d: Port["direction"]) => source.direction === d && target.direction === d;
  if (both("output")) return refuse("direction", t("Both ports are outputs. Connect an output to an input."));
  if (both("input")) return refuse("direction", t("Both ports are inputs. Connect an output to an input."));
  return refuse("direction", t("Wrong direction. Connect an output to an input."));
}

function occupiedRefusal(nodes: SchematicNode[], nodeId: string, port: Port): ConnectionRefusal {
  return refuse(
    "occupied",
    t("{port} already has a connection. To allow more, turn on Multi-connect (\"M\") for that port in the device editor.", { port: portOnDevice(nodes, nodeId, port) }),
  );
}

/** Connect-time rules, shared by the store's isValidConnection, its refusal explanation
 *  (#439), and port-edit revalidation (#306): null when the connection is allowed,
 *  otherwise the first rule that refused it. `excludeEdgeId` is left out of the
 *  duplicate-handle checks.
 *
 *  A connector mismatch between two ordinary ports is NOT a refusal — onConnect takes
 *  those into the adapter flow. Only a pass-through port's face is refused here. */
export function connectionRefusal(
  nodes: SchematicNode[],
  edges: ConnectionEdge[],
  connection: Connection,
  excludeEdgeId: string | null,
): ConnectionRefusal | null {
  // Exactly one end on a stub tag means a stub leg is being re-routed — judged against
  // the far device instead, since a tag is not a port. (Tag handles are not connectable,
  // so this is only ever reached from a reconnect drag, never a fresh one.)
  const tagId = stubTagEndOf(connection, nodes);
  if (tagId) return stubLegRefusal(nodes, edges, connection, tagId, excludeEdgeId);

  const sourcePort = getPortFromHandle(
    nodes,
    connection.source,
    connection.sourceHandle,
  );
  const targetPort = getPortFromHandle(
    nodes,
    connection.target,
    connection.targetHandle,
  );

  if (!sourcePort || !targetPort) return refuse("not-a-port", t("Connections run between two ports."));

  // ── Passthrough port handling ────────────────────────────────────────
  const srcIsPassthrough = sourcePort.direction === "passthrough";
  const tgtIsPassthrough = targetPort.direction === "passthrough";

  if (srcIsPassthrough || tgtIsPassthrough) {
    // Detect which face of each passthrough port this connection uses
    const srcSide = connection.sourceHandle?.endsWith("-rear") ? "rear"
      : connection.sourceHandle?.endsWith("-front") ? "front"
      : undefined;
    const tgtSide = connection.targetHandle?.endsWith("-rear") ? "rear"
      : connection.targetHandle?.endsWith("-front") ? "front"
      : undefined;

    // Block same-device connections unless both handles are "-front" on a patch-panel
    // (that's a patch cable connecting two front-face jacks on the same panel)
    if (connection.source === connection.target) {
      const srcNode = nodes.find((n) => n.id === connection.source);
      const isFrontToFront = srcSide === "front" && tgtSide === "front";
      const isPatchPanel = (srcNode as DeviceNode | undefined)?.data?.deviceType === "patch-panel";
      if (!isFrontToFront || !isPatchPanel) {
        return refuse("same-device", t("A device can't connect to itself. Only a patch panel's front jacks patch to each other."));
      }
    }

    // Resolve the effective connector type for each side
    const srcConnector = srcIsPassthrough
      ? (srcSide === "rear" ? sourcePort.rearConnectorType : srcSide === "front" ? sourcePort.frontConnectorType : sourcePort.connectorType)
      : sourcePort.connectorType;
    const tgtConnector = tgtIsPassthrough
      ? (tgtSide === "rear" ? targetPort.rearConnectorType : tgtSide === "front" ? targetPort.frontConnectorType : targetPort.connectorType)
      : targetPort.connectorType;

    // Connector compatibility (bare-wire always passes)
    const srcFace = srcConnector ?? sourcePort.connectorType;
    const tgtFace = tgtConnector ?? targetPort.connectorType;
    if (!areConnectorsCompatible(srcFace, tgtFace)) {
      // areConnectorsCompatible passes when either is missing, so both are set here.
      // Pass-through ports are judged here and never reach onConnect's adapter flow.
      return refuse(
        "connector",
        t("Connector mismatch: {a} won't mate with {b}, and a pass-through port can't take an adapter.", { a: connectorLabel(srcFace!), b: connectorLabel(tgtFace!) }),
      );
    }

    // Signal-type check: if either port inherits its signal from edges we can't know it
    // at connection time, so we accept anything. Otherwise use effectiveSignalType.
    const srcSignal = effectiveSignalType(sourcePort, connection.source, edges, srcIsPassthrough ? srcSide : undefined);
    const tgtSignal = effectiveSignalType(targetPort, connection.target, edges, tgtIsPassthrough ? tgtSide : undefined);
    const srcInherits = sourcePort.inheritsSignal && srcSignal === sourcePort.signalType;
    const tgtInherits = targetPort.inheritsSignal && tgtSignal === targetPort.signalType;
    if (!srcInherits && !tgtInherits && srcSignal !== tgtSignal) {
      const netBypass = NETWORK_SIGNAL_TYPES.has(srcSignal) && NETWORK_SIGNAL_TYPES.has(tgtSignal);
      const bareBypass = BARE_WIRE_CONNECTORS.has(srcConnector ?? "none" as never) ||
        BARE_WIRE_CONNECTORS.has(tgtConnector ?? "none" as never);
      const pairBypass = areSignalPairsCompatible(srcSignal, tgtSignal);
      if (!netBypass && !bareBypass && !pairBypass) return signalMismatch(srcSignal, tgtSignal);
    }

    // Duplicate-handle guard (same as non-passthrough below)
    if (!sourcePort.multiConnect) {
      const dup = edges.some(
        (e) => e.id !== excludeEdgeId && e.source === connection.source && e.sourceHandle === connection.sourceHandle,
      );
      if (dup) return occupiedRefusal(nodes, connection.source, sourcePort);
    }
    if (!targetPort.multiConnect) {
      const dup = edges.some(
        (e) => e.id !== excludeEdgeId && e.target === connection.target && e.targetHandle === connection.targetHandle,
      );
      if (dup) return occupiedRefusal(nodes, connection.target, targetPort);
    }

    return null;
  }
  // ── End passthrough handling ─────────────────────────────────────────

  // Network signal types (ethernet, dante, etc.) can connect in any direction
  const networkBypass = NETWORK_SIGNAL_TYPES.has(sourcePort.signalType) && NETWORK_SIGNAL_TYPES.has(targetPort.signalType);
  // Bare-wire connectors (phoenix/terminal-block) bypass signal type checks — if you're
  // screwing bare wire into screw terminals, you presumably know what signal you're carrying
  const bareWireBypass = !!sourcePort.connectorType && !!targetPort.connectorType &&
    BARE_WIRE_CONNECTORS.has(sourcePort.connectorType) && BARE_WIRE_CONNECTORS.has(targetPort.connectorType);
  const signalBypass = areSignalsCompatibleViaConnector(
    sourcePort.signalType, sourcePort.connectorType,
    targetPort.signalType, targetPort.connectorType,
  ) || areSignalPairsCompatible(sourcePort.signalType, targetPort.signalType);
  if (!networkBypass && !bareWireBypass) {
    const canSource = sourcePort.direction === "output" || sourcePort.direction === "bidirectional";
    const canTarget = targetPort.direction === "input" || targetPort.direction === "bidirectional";
    if (!canSource || !canTarget) {
      // onConnect takes a signal mismatch between any two ordinary ports but a pair of
      // inputs into the adapter dialog, which talks about the signals — so the reason
      // has to name the signals too, or the ghost and the drop disagree.
      const bothInputs = sourcePort.direction === "input" && targetPort.direction === "input";
      if (
        !bothInputs &&
        sourcePort.signalType !== targetPort.signalType &&
        !areSignalPairsCompatible(sourcePort.signalType, targetPort.signalType)
      ) {
        return signalMismatch(sourcePort.signalType, targetPort.signalType);
      }
      return directionRefusal(sourcePort, targetPort);
    }
  }
  if (sourcePort.signalType !== targetPort.signalType && !networkBypass && !bareWireBypass && !signalBypass) {
    return signalMismatch(sourcePort.signalType, targetPort.signalType);
  }

  // Multicable ports can only connect to other multicable ports
  const srcIsMulticable = sourcePort.isMulticable ?? false;
  const tgtIsMulticable = targetPort.isMulticable ?? false;
  if (srcIsMulticable !== tgtIsMulticable) {
    const trunk = srcIsMulticable
      ? portOnDevice(nodes, connection.source, sourcePort)
      : portOnDevice(nodes, connection.target, targetPort);
    const single = srcIsMulticable
      ? portOnDevice(nodes, connection.target, targetPort)
      : portOnDevice(nodes, connection.source, sourcePort);
    return refuse("multicable", t("{trunk} is a multicable trunk and {single} isn't. Trunks only connect to other trunks.", { trunk, single }));
  }

  // Don't allow multiple connections to the same handle, unless the port is multi-connect
  if (!targetPort.multiConnect) {
    const duplicateTarget = edges.some(
      (e) =>
        e.id !== excludeEdgeId &&
        e.target === connection.target &&
        e.targetHandle === connection.targetHandle,
    );
    if (duplicateTarget) return occupiedRefusal(nodes, connection.target, targetPort);
  }

  if (!sourcePort.multiConnect) {
    const duplicateSource = edges.some(
      (e) =>
        e.id !== excludeEdgeId &&
        e.source === connection.source &&
        e.sourceHandle === connection.sourceHandle,
    );
    if (duplicateSource) return occupiedRefusal(nodes, connection.source, sourcePort);
  }

  // For bidirectional ports, block the opposite side if one side is already connected
  if (sourcePort.direction === "bidirectional" && connection.sourceHandle) {
    const baseId = connection.sourceHandle.replace(/-(in|out|rear|front)$/, "");
    const otherHandle = connection.sourceHandle.endsWith("-out")
      ? `${baseId}-in`
      : `${baseId}-out`;
    const otherConnected = edges.some(
      (e) =>
        (e.source === connection.source && e.sourceHandle === otherHandle) ||
        (e.target === connection.source && e.targetHandle === otherHandle),
    );
    if (otherConnected) {
      return refuse("occupied", t("{port} is already connected on its other side.", { port: portOnDevice(nodes, connection.source, sourcePort) }));
    }
  }
  if (targetPort.direction === "bidirectional" && connection.targetHandle) {
    const baseId = connection.targetHandle.replace(/-(in|out|rear|front)$/, "");
    const otherHandle = connection.targetHandle.endsWith("-in")
      ? `${baseId}-out`
      : `${baseId}-in`;
    const otherConnected = edges.some(
      (e) =>
        (e.source === connection.target && e.sourceHandle === otherHandle) ||
        (e.target === connection.target && e.targetHandle === otherHandle),
    );
    if (otherConnected) {
      return refuse("occupied", t("{port} is already connected on its other side.", { port: portOnDevice(nodes, connection.target, targetPort) }));
    }
  }

  return null;
}

/** Connect-time validity: true when connectionRefusal finds nothing to refuse. */
function validateConnection(
  nodes: SchematicNode[],
  edges: ConnectionEdge[],
  connection: Connection,
  excludeEdgeId: string | null,
): boolean {
  return connectionRefusal(nodes, edges, connection, excludeEdgeId) === null;
}

/** Which face of a passthrough port a handle addresses ("p1-front" → "front"). */
function handleFace(handle: string | null | undefined): "rear" | "front" | undefined {
  return handle?.endsWith("-rear") ? "rear" : handle?.endsWith("-front") ? "front" : undefined;
}

/** The connector a cable on this handle actually mates with: the front/rear face
 *  connector for a passthrough port, plain connectorType otherwise — the same
 *  resolution validateConnection applies. */
function faceConnector(port: Port, handle: string | null | undefined): ConnectorType | undefined {
  if (port.direction !== "passthrough") return port.connectorType;
  const face = handleFace(handle);
  return face === "rear" ? port.rearConnectorType
    : face === "front" ? port.frontConnectorType
    : port.connectorType;
}

/** After a device's ports are edited, find connections on that device that the new
 *  port properties make invalid — connector/signal types, but also direction,
 *  multi-connect, and multicore — using the same rules as connect time (#306).
 *  Connections the user already accepted as mismatched (connectorMismatch /
 *  allowIncompatible) are skipped. Pure so it can be unit-tested. */
export function findInvalidatedConnections(
  nodes: SchematicNode[],
  edges: ConnectionEdge[],
  nodeId: string,
  oldPorts: Port[],
): PortEditConflict[] {
  const node = nodes.find((n) => n.id === nodeId && n.type === "device");
  if (!node) return [];
  const oldById = new Map(oldPorts.map((p) => [p.id, p]));
  const changed = new Set<string>();
  for (const p of (node.data as DeviceData).ports) {
    const old = oldById.get(p.id);
    if (!old) continue;
    if (
      old.connectorType !== p.connectorType ||
      old.signalType !== p.signalType ||
      old.frontConnectorType !== p.frontConnectorType ||
      old.rearConnectorType !== p.rearConnectorType ||
      old.direction !== p.direction ||
      (old.multiConnect ?? false) !== (p.multiConnect ?? false) ||
      (old.isMulticable ?? false) !== (p.isMulticable ?? false)
    ) {
      changed.add(p.id);
    }
  }
  if (changed.size === 0) return [];

  // Handles are usually the bare port id; bidirectional/passthrough ports append
  // -in/-out/-rear/-front. Port ids can themselves end in such a suffix, so prefer
  // an exact id match before stripping — same contract as getPortFromHandle.
  const portIds = new Set((node.data as DeviceData).ports.map((p) => p.id));
  const handlePortId = (h: string) =>
    portIds.has(h) ? h : h.replace(/-(in|out|rear|front)$/, "");

  const conflicts: PortEditConflict[] = [];
  for (const e of edges) {
    const touchesEdit =
      (e.source === nodeId && changed.has(handlePortId(e.sourceHandle ?? ""))) ||
      (e.target === nodeId && changed.has(handlePortId(e.targetHandle ?? "")));
    if (!touchesEdit) continue;
    if (e.data?.connectorMismatch || e.data?.allowIncompatible) continue;

    const sourcePort = getPortFromHandle(nodes, e.source, e.sourceHandle ?? null);
    const targetPort = getPortFromHandle(nodes, e.target, e.targetHandle ?? null);
    if (!sourcePort || !targetPort) continue;

    const connection: Connection = {
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
    };

    // Classify (and later adapt) by what the cable actually plugs into: the face
    // connector on passthrough ports and the effective (possibly inherited) signal.
    const sourceConnector = faceConnector(sourcePort, e.sourceHandle);
    const targetConnector = faceConnector(targetPort, e.targetHandle);
    const sourceSignal = effectiveSignalType(
      sourcePort, e.source, edges,
      sourcePort.direction === "passthrough" ? handleFace(e.sourceHandle) : undefined,
    );
    const targetSignal = effectiveSignalType(
      targetPort, e.target, edges,
      targetPort.direction === "passthrough" ? handleFace(e.targetHandle) : undefined,
    );

    const push = (reason: PortEditConflict["reason"]) =>
      conflicts.push({
        edgeId: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? null,
        targetHandle: e.targetHandle ?? null,
        sourcePort,
        targetPort,
        sourceConnector,
        targetConnector,
        sourceSignal,
        targetSignal,
        reason,
      });

    if (!validateConnection(nodes, edges, connection, e.id)) {
      const connectorsBad =
        !!sourceConnector && !!targetConnector &&
        !areConnectorsCompatible(sourceConnector, targetConnector);
      // Matching connectors and signals that still fail validation mean a cause no
      // adapter can bridge (direction, multi-connect, multicore) — say so honestly.
      push(
        connectorsBad && sourceSignal === targetSignal ? "connector-mismatch"
          : sourceSignal !== targetSignal ? "signal-mismatch"
          : "incompatible",
      );
      continue;
    }

    // Connector mismatches don't fail isValidConnection — onConnect handles them
    // with the adapter flow — so apply the same connector checks here.
    if (
      sourceConnector && targetConnector &&
      ((sourceConnector !== targetConnector &&
        !areConnectorsCompatible(sourceConnector, targetConnector)) ||
        needsAdapter(sourceConnector, targetConnector))
    ) {
      push("connector-mismatch");
    }
  }
  return conflicts;
}

/** Revalidate every device whose ports differ between two whole-schematic states.
 *  Redo re-applies the very port edit the user undid, so it has to re-stage that
 *  edit's conflicts rather than land the invalid cables silently (#326). Devices
 *  absent from the outgoing state, and ports the restore added or removed, aren't
 *  edits — findInvalidatedConnections only looks at ports present on both sides. */
function revalidateRestoredState(
  fromNodes: SchematicNode[],
  toNodes: SchematicNode[],
  toEdges: ConnectionEdge[],
): PortEditConflict[] {
  const portsBefore = new Map<string, Port[]>();
  for (const n of fromNodes) {
    if (n.type === "device") portsBefore.set(n.id, (n.data as DeviceData).ports);
  }
  const conflicts: PortEditConflict[] = [];
  // A cable between two restored devices is found from each end — one conflict each.
  const seen = new Set<string>();
  for (const n of toNodes) {
    if (n.type !== "device") continue;
    const oldPorts = portsBefore.get(n.id);
    if (!oldPorts) continue;
    for (const c of findInvalidatedConnections(toNodes, toEdges, n.id, oldPorts)) {
      if (seen.has(c.edgeId)) continue;
      seen.add(c.edgeId);
      conflicts.push(c);
    }
  }
  return conflicts;
}

function removeOrphanedEdges(nodes: SchematicNode[], edges: ConnectionEdge[]): ConnectionEdge[] {
  return edges.filter((e) => {
    const srcNode = nodes.find((n) => n.id === e.source);
    const tgtNode = nodes.find((n) => n.id === e.target);
    if (!srcNode || !tgtNode) return false;
    if (srcNode.type === "device" && !getPortFromHandle(nodes, e.source, e.sourceHandle ?? null)) return false;
    if (tgtNode.type === "device" && !getPortFromHandle(nodes, e.target, e.targetHandle ?? null)) return false;
    return true;
  });
}

/** Unique key for custom template management (order, groups, deletion). */
function templateKey(t: DeviceTemplate): string {
  return t.id ?? t.deviceType;
}

/** Identity of a user template that has since been promoted into the bundled library.
 *  Matched on id *and* label: id alone would be marginally unsafe, since user templates
 *  get `custom-${Date.now()}` ids and two people could in principle mint the same id for
 *  different devices. */
function bundledIdentity(t: DeviceTemplate): string {
  return `${t.id}\u0000${t.label}`;
}
const BUNDLED_TEMPLATE_IDENTITIES = new Set(
  DEVICE_TEMPLATES.filter((t) => t.id).map(bundledIdentity),
);

/** Drop local user templates that now ship in the bundled library. The FACE house
 *  library used to be handed around as a device archive that everyone imported by hand;
 *  now that it's bundled (src/devices/face-library.ts), those local copies would show up
 *  twice — once under "User Templates" and once in their category section. Devices
 *  already placed on the canvas are unaffected: they carry their own port copies and
 *  still resolve by templateId, since the bundled entries kept the archive's ids. */
function dropBundledDuplicates(templates: DeviceTemplate[]): DeviceTemplate[] {
  return templates.filter((t) => !BUNDLED_TEMPLATE_IDENTITIES.has(bundledIdentity(t)));
}

function loadCustomTemplates(): DeviceTemplate[] {
  return readStoredCustomTemplates() ?? [];
}

/**
 * The stored custom template list, or null when nothing has ever been saved (or storage is
 * unreadable). A stored "[]" — a library the user cleared — is a real, empty list (#251).
 */
function readStoredCustomTemplates(): DeviceTemplate[] | null {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (raw == null) return null;
    const templates = JSON.parse(raw) as DeviceTemplate[];
    if (!Array.isArray(templates)) return null;
    // Migrate legacy custom templates: move unique key from deviceType to id
    for (const t of templates) {
      if (!t.id && t.deviceType.startsWith("custom-")) {
        t.id = t.deviceType;
      }
    }
    // FACE: Schuko ports saved before the upstream merge say "cee-7-7".
    const renamedConnectors = migrateLegacyConnectorTypes(templates);
    const deduped = dropBundledDuplicates(templates);
    // Write the cleanup back so it's a one-time migration rather than a per-load filter.
    if (deduped.length !== templates.length || renamedConnectors > 0) saveCustomTemplates(deduped);
    return deduped;
  } catch {
    return null;
  }
}

function saveCustomTemplates(templates: DeviceTemplate[]) {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
  } catch {
    // silently fail
  }
}

/**
 * The custom template list to mutate. Every tab of the app (and the installed app) shares one
 * localStorage but keeps its own in-memory copy, so a tab that missed another tab's writes
 * would otherwise save its stale list back over them — wiping devices imported elsewhere, or
 * resurrecting ones deleted or cleared there (#251). Whatever is stored is the truth; memory
 * is used only when nothing has been stored yet or storage can't be read.
 */
function withStoredCustomTemplates(inMemory: DeviceTemplate[]): DeviceTemplate[] {
  return readStoredCustomTemplates() ?? inMemory;
}

/** Same idea for the library order list (#251). */
function withStoredCustomTemplateOrder(inMemory: string[]): string[] {
  try {
    const raw = localStorage.getItem(TEMPLATE_META_KEY);
    const order = raw ? (JSON.parse(raw) as CustomTemplateMeta).order : undefined;
    if (Array.isArray(order)) return order;
  } catch { /* use memory */ }
  return inMemory;
}

function loadCustomTemplateMeta(templates: DeviceTemplate[]): CustomTemplateMeta {
  try {
    const raw = localStorage.getItem(TEMPLATE_META_KEY);
    if (raw) return JSON.parse(raw) as CustomTemplateMeta;
  } catch { /* fall through */ }
  // First load: initialize from current template order
  return { groups: [], order: templates.map((t) => templateKey(t)), groupAssignments: {} };
}

function loadLibraryMeta(): LibraryMeta {
  try {
    const raw = localStorage.getItem(LIBRARY_META_KEY);
    const meta = raw ? (JSON.parse(raw) as LibraryMeta) : null;
    return meta && typeof meta === "object" && !Array.isArray(meta) ? meta : {};
  } catch {
    return {};
  }
}

function saveLibraryMeta(meta: LibraryMeta) {
  try {
    localStorage.setItem(LIBRARY_META_KEY, JSON.stringify(meta));
  } catch {
    // silently fail
  }
}

function saveCustomTemplateMeta(meta: CustomTemplateMeta) {
  try {
    localStorage.setItem(TEMPLATE_META_KEY, JSON.stringify(meta));
  } catch {
    // silently fail
  }
}

function loadCategoryOrder(): string[] | null {
  try {
    const raw = localStorage.getItem(CATEGORY_ORDER_KEY);
    return raw ? (JSON.parse(raw) as string[]) : null;
  } catch { return null; }
}

function saveCategoryOrder(order: string[] | null) {
  try {
    if (order) localStorage.setItem(CATEGORY_ORDER_KEY, JSON.stringify(order));
    else localStorage.removeItem(CATEGORY_ORDER_KEY);
  } catch { /* silently fail */ }
}

const _initCustomTemplates = loadCustomTemplates();
const _initCustomMeta = loadCustomTemplateMeta(_initCustomTemplates);

export const useSchematicStore = create<SchematicState>((set, get) => ({
  nodes: [],
  edges: [],
  schematicName: "Untitled Schematic",
  loadSeq: 0,
  editingNodeId: null,
  creatingNodeId: null,
  customTemplates: _initCustomTemplates,
  ownedGear: [],
  showOwnedGearPane: false,
  libraryActiveTab: "devices",
  customTemplateGroups: _initCustomMeta.groups,
  customTemplateOrder: _initCustomMeta.order,
  customTemplateGroupAssignments: _initCustomMeta.groupAssignments,
  libraryMeta: loadLibraryMeta(),
  categoryOrder: loadCategoryOrder(),
  routedEdges: {},
  routingDebugData: null,
  deviceContextMenu: null,
  setDeviceContextMenu: (menu) => set({ deviceContextMenu: menu }),
  bulkDeviceEditOpen: false,
  setBulkDeviceEditOpen: (open) => set({ bulkDeviceEditOpen: open }),
  bulkConnectionEditOpen: false,
  setBulkConnectionEditOpen: (open) => set({ bulkConnectionEditOpen: open }),
  deviceSwapTarget: null,
  edgeContextMenu: null,
  roomContextMenu: null,
  stubLabelContextMenu: null,
  textStubContextMenu: null,
  portContextMenu: null,
  autoRoute: true,
  _edgeWaypointStash: null,
  autoRouteConfirmPending: false,
  edgeHitboxSize: 10,
  panMode: DEFAULT_PAN_MODE,
  debugEdges: false,
  debugShowLabels: true,
  debugShowObstacles: true,
  debugShowPenalties: true,
  debugShowWaypoints: true,
  debugShowGrid: true,
  routingParamVersion: 0,
  resizeGuides: [],
  isDemo: false,
  isDragging: false,
  isRouting: false,
  overlapNodeId: null,
  undoSize: 0,
  redoSize: 0,
  printView: false,
  printPaperId: "arch-d",
  printOrientation: "landscape" as Orientation,
  printScale: 1.0,
  printCustomWidthIn: 24,
  printCustomHeightIn: 36,
  printOriginOffsetX: 0,
  printOriginOffsetY: 0,
  printTitleBlockEnabled: true,
  colorKeyEnabled: false,
  colorKeyCorner: "bottom-left" as "top-left" | "top-right" | "bottom-left" | "bottom-right",
  colorKeyColumns: 1,
  colorKeyPage: "all" as "first" | "last" | "all",
  colorKeyOverrides: undefined,
  cableCosts: undefined,
  bundles: {},
  roomDistances: undefined,
  distanceSettings: undefined,
  kabelEinstellungen: undefined,
  netzwerk: leeresNetzwerk(),
  titleBlock: { showName: "", venue: "", designer: "", engineer: "", date: "", drawingTitle: "", company: "", revision: "", logo: "", customFields: [] },
  titleBlockLayout: createDefaultLayout(),
  signalColors: undefined,
  wallMaterials: undefined,
  signalLineStyles: undefined,
  documentTypes: {},
  reportLayouts: {},
  reportHiddenColumns: {},
  globalReportHeaderLayout: null,
  globalReportFooterLayout: null,
  hiddenSignalTypes: "",
  hiddenPinSignalTypes: "",
  hideUnconnectedPorts: false,
  showPortCounts: false,
  templateHiddenSignals: {},
  templatePresets: {},
  favoriteTemplates: [],
  scrollConfig: { ...DEFAULT_SCROLL_CONFIG },
  cableNamingScheme: "type-prefix" as "sequential" | "type-prefix",
  labelCase: DEFAULT_LABEL_CASE,
  currency: "USD",
  status: undefined,
  showLineJumps: true,
  showMinimap: loadShowMinimap(),
  companyProfile: loadCompanyProfile(),
  mcpBridgeEnabled: loadMcpEnabled(),
  mcpBridgeToken: loadMcpToken(),
  mcpBridgePort: loadMcpPort(),
  mcpBridgeMode: loadMcpMode(),
  mcpRelayEnabled: loadMcpRelayEnabled(),
  mcpBridgeStatus: "off",
  mcpBridgeStatusDetail: undefined,
  showFacePlateDetail: false,
  showConnectionLabels: true,
  showCableIdLabels: true,
  showCustomLabels: true,
  showCableLengthLabels: false,
  cableIdGap: 4,
  cableIdMidOffset: 0,
  cableIdLabelMode: "endpoint" as "endpoint" | "midpoint",
  stubLabelShowArrow: DEFAULT_STUB_LABEL_SHOW_ARROW,
  stubLabelShowPort: DEFAULT_STUB_LABEL_SHOW_PORT,
  stubLabelShowRoom: DEFAULT_STUB_LABEL_SHOW_ROOM,
  stubLabelPageMode: DEFAULT_STUB_LABEL_PAGE_MODE,
  defaultConnectionType: DEFAULT_CONNECTION_TYPE,
  useShortNames: false,
  // Default on, matching newSchematic(). Devices leaving data.wrapLabel undefined inherit this.
  wrapDeviceLabels: true,
  appDefaultDeviceHeaderColor: loadAppDefaultHeaderColor(),
  defaultDeviceHeaderColor: undefined,
  appDefaultStubLabelMode: loadAppDefaultStubLabelMode(),
  defaultStubLabelMode: undefined,
  cableIdMap: {},
  cloudSchematicId: null,
  cloudSavedAt: null,
  odooDrawing: null,
  fileHandle: null,
  isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
  pendingIncompatibleConnection: null,
  pendingPortEditConflicts: null,
  hideAdapters: false,
  hiddenAdapterNodeIds: new Set(),
  hiddenVirtualEdgeIds: new Set(),
  virtualEdgeGradients: {},
  patchAssignEdgeId: null,
  patchTracedEdgeId: null,
  pages: [],
  activePage: "schematic",

  setHideAdapters: (hide) => {
    const state = get();
    // Update adapter wrapper styles now so React Flow re-measures hidden/shown adapters
    // without waiting for the next route; the route builders re-sync against the same
    // resolved set when they publish it.
    const updatedNodes = syncHiddenAdapterStyles(
      state.nodes,
      resolveHiddenAdapterIds(state.nodes, hide, state.edges),
    );
    set({ hideAdapters: hide, nodes: updatedNodes });
    get().saveToLocalStorage();
  },

  onNodesChange: (changes) => {
    const updated = applyNodeChanges(changes, get().nodes) as SchematicNode[];
    // Keep room zIndex pinned below devices and lines (React Flow may reset it), in the
    // order the rooms are stacked (roomStacking.ts).
    const roomZ = roomZIndexes(updated);
    const normalized = updated.map((n) => {
      if (n.type !== "room") return n;
      const locked = (n.data as import("./types").RoomData).locked;
      return {
        ...n,
        zIndex: roomZ.get(n.id) ?? -1,
        selectable: !locked,
        className: locked ? "locked" : undefined,
      };
    });
    // Mirror waypoint node positions back to canonical edge.data.manualWaypoints
    // so the router and persistence see drag/multi-select-drag results.
    const hasPositionChange = changes.some((c) => c.type === "position");
    const oldEdges = get().edges;
    const newEdges = hasPositionChange
      ? syncEdgesFromWaypointNodes(oldEdges, normalized)
      : oldEdges;
    set({ nodes: normalized, ...(newEdges !== oldEdges ? { edges: newEdges } : {}) });
    scheduleAutosave();
  },

  onEdgesChange: (changes) => {
    const hasRemove = changes.some((c) => c.type === "remove");
    if (hasRemove) {
      const state = get();
      pushUndo({ nodes: state.nodes, edges: state.edges });
    }
    const newEdges = applyEdgeChanges(changes, get().edges) as ConnectionEdge[];
    if (hasRemove) {
      // Losing one leg of a stubbed connection also strands its partner leg and both
      // tags (#318) — cascade that first, so the waypoint reconcile below sees the final
      // edge list and doesn't leave path handles behind for the cascaded leg.
      const healed = reconcileStubPairs(get().nodes, newEdges);
      set({ edges: healed.edges, nodes: reconcileWaypointNodes(healed.nodes, healed.edges) });
    } else {
      set({ edges: newEdges });
    }
    scheduleAutosave();
  },

  onConnect: (connection) => {
    const state = get();
    if (!state.isValidConnection(connection)) {
      // Check if the failure is specifically a signal-type mismatch
      const srcPort = getPortFromHandle(state.nodes, connection.source, connection.sourceHandle);
      const tgtPort = getPortFromHandle(state.nodes, connection.target, connection.targetHandle);
      if (srcPort && tgtPort) {
        // Port directions mostly no longer gate this branch: a reversed adapter
        // legitimately bridges into a strict output (the device hosts the adapter's
        // plug — #310), and canWireAdapterBridge inside the matcher judges direction
        // fit per orientation. Two pairs stay out: passthroughs keep their own
        // validation path (except network-to-network, which this branch always
        // admitted), and input-to-input has no drawable outcome at all — no adapter
        // leg, nor a forced connection, can ever be drawn from a strict input.
        const networkBypass = NETWORK_SIGNAL_TYPES.has(srcPort.signalType) && NETWORK_SIGNAL_TYPES.has(tgtPort.signalType);
        const bridgeable =
          ((srcPort.direction !== "passthrough" && tgtPort.direction !== "passthrough") || networkBypass) &&
          !(srcPort.direction === "input" && tgtPort.direction === "input");
        if (bridgeable && srcPort.signalType !== tgtPort.signalType && !areSignalPairsCompatible(srcPort.signalType, tgtPort.signalType)) {
          // Auto-insert if exactly one adapter matches; otherwise (zero or many) the
          // dialog opens — a signal-mismatch drop must never end silently (#310).
          const allTemplates = [...DEVICE_TEMPLATES, ...state.customTemplates];
          const adapterMatches = findAdaptersForSignalBridge(
            srcPort.signalType, tgtPort.signalType, allTemplates,
            { sourcePort: srcPort, targetPort: tgtPort },
          );
          const pendingConn = { connection, sourcePort: srcPort, targetPort: tgtPort, reason: "signal-mismatch" as const };
          set({ pendingIncompatibleConnection: pendingConn });
          if (adapterMatches.length === 1) {
            // A refused insert (e.g. a preset reshaped the adapter's ports) clears the
            // pending state — restore it so the dialog reports instead of silence.
            if (!get().insertAdapterBetween(adapterMatches[0])) {
              set({ pendingIncompatibleConnection: pendingConn });
            }
          }
        }
      }
      return;
    }

    const sourcePort = getPortFromHandle(
      state.nodes,
      connection.source,
      connection.sourceHandle,
    );
    const targetPort = getPortFromHandle(
      state.nodes,
      connection.target,
      connection.targetHandle,
    );

    // Check if connector types are mismatched (any mismatch, not just CONNECTOR_ACCEPTS pairs)
    const connectorsDiffer = sourcePort && targetPort &&
      sourcePort.connectorType && targetPort.connectorType &&
      sourcePort.connectorType !== targetPort.connectorType &&
      !areConnectorsCompatible(sourcePort.connectorType, targetPort.connectorType);

    if (connectorsDiffer) {
      const allTemplates = [...DEVICE_TEMPLATES, ...state.customTemplates];
      const adapterMatches = findAdaptersForConnectorBridge(
        sourcePort.connectorType!,
        targetPort.connectorType!,
        sourcePort.signalType,
        allTemplates,
        { sourcePort, targetPort },
      );

      // Exactly one match auto-inserts (insertAdapterBetween handles its own undo);
      // zero or multiple show the dialog for the user to choose (or connect anyway).
      const pendingConn = { connection, sourcePort, targetPort, reason: "connector-mismatch" as const };
      set({ pendingIncompatibleConnection: pendingConn });
      if (adapterMatches.length === 1 && !get().insertAdapterBetween(adapterMatches[0])) {
        // A refused insert clears the pending state — restore it so the dialog
        // reports instead of the drop ending silently (#310).
        set({ pendingIncompatibleConnection: pendingConn });
      }
      return;
    }

    // Also handle CONNECTOR_ACCEPTS adapter pairs (compatible but needs adapter cable)
    if (sourcePort && targetPort && needsAdapter(sourcePort.connectorType, targetPort.connectorType)) {
      const allTemplates = [...DEVICE_TEMPLATES, ...state.customTemplates];
      const adapterMatches = findAdaptersForConnectorBridge(
        sourcePort.connectorType!,
        targetPort.connectorType!,
        sourcePort.signalType,
        allTemplates,
        { sourcePort, targetPort },
      );

      const pendingConn = { connection, sourcePort, targetPort, reason: "connector-mismatch" as const };
      set({ pendingIncompatibleConnection: pendingConn });
      if (adapterMatches.length === 1 && !get().insertAdapterBetween(adapterMatches[0])) {
        set({ pendingIncompatibleConnection: pendingConn });
      }
      return;
    }

    pushUndo({ nodes: state.nodes, edges: state.edges });

    const connectorMismatch = !areConnectorsCompatible(
      sourcePort?.connectorType,
      targetPort?.connectorType,
    );

    // Check if either port is direct-attach (adapter plugs directly into device)
    const isDirectAttach = sourcePort?.directAttach || targetPort?.directAttach;

    const newEdgeData: ConnectionData = {
      signalType: sourcePort?.signalType ?? "custom",
      ...(connectorMismatch ? { connectorMismatch: true } : {}),
      ...(isDirectAttach ? { directAttach: true } : {}),
    };
    const existingEdges = ensureUniqueEdgeIds(state.edges);
    const newEdge: ConnectionEdge = {
      id: nextEdgeId(existingEdges),
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
      data: newEdgeData,
      style: {
        stroke: resolveEdgeStroke(newEdgeData),
        strokeWidth: isDirectAttach ? 1 : 2,
      },
    };

    set({
      nodes: existingEdges === state.edges ? state.nodes : reconcileWaypointNodes(state.nodes, existingEdges),
      edges: [...existingEdges, newEdge],
    });

    // A "stub" default runs the brand-new connection straight through the same
    // conversion the right-click action uses, so drawing a connection and stubbing it
    // by hand land on byte-identical state (#353).
    if (!applyDefaultConnectionType(newEdge.id)) get().saveToLocalStorage();
    warnNewExclusiveConflicts(state.edges);
  },

  addDevice: (template, position) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });

    // Check for a project preset for this template
    const preset = template.id ? state.templatePresets[template.id] : undefined;

    let ports: Port[];
    let hiddenPorts: string[] | undefined;
    let color = template.color;

    if (preset) {
      // Clone preset ports, then map preset hiddenPorts through old→new ID mapping
      const cloned = clonePorts(preset.ports);
      const idMap = new Map<string, string>();
      preset.ports.forEach((p, i) => {
        idMap.set(p.id, cloned[i].id);
        // Preserve templatePortId across the preset → placement clone.
        if (p.templatePortId) cloned[i].templatePortId = p.templatePortId;
      });
      ports = cloned;
      hiddenPorts = preset.hiddenPorts?.map((id) => idMap.get(id) ?? id).filter((id) => cloned.some((p) => p.id === id));
      color = preset.color ?? template.color;
    } else {
      ports = clonePorts(template.ports);
      // Stamp templatePortId so sync can reconcile even if port IDs drift.
      ports.forEach((p, i) => { p.templatePortId = template.ports[i].id; });
    }

    // Header color for a freshly placed device — the project preset's saved color, then the
    // template's own saved color, then the project override, then the app preference, then
    // nothing at all (the theme's surface color). A color saved onto this template or its
    // preset is about this device specifically, so it beats both defaults. Stamped here so a
    // later change to any of them leaves this device alone (#354).
    const headerColor = resolveDeviceHeaderColor(
      preset?.headerColor,
      template.headerColor,
      state.defaultDeviceHeaderColor,
      state.appDefaultDeviceHeaderColor,
    );

    // Initialize expansion slots from template (recursively handles sub-slots)
    let installedSlots: InstalledSlot[] | undefined;
    let missingCards: MissingSlotCard[] = [];
    if (template.slots && template.slots.length > 0) {
      const result = processTemplateSlots(template.slots, state.customTemplates);
      installedSlots = result.installedSlots;
      missingCards = result.missingCards;
      // A template saved by an older build (or a preset saved from a fitted chassis) also lists
      // the installed cards' ports as its own; the cards just brought them again. Drop those
      // copies, keeping any whose card didn't resolve (#422).
      const { kept, replacedBy } = dropBakedCardPorts(ports, result.ports);
      if (replacedBy.size > 0 && hiddenPorts) {
        hiddenPorts = hiddenPorts.map((id) => replacedBy.get(id)?.id ?? id);
      }
      ports = [...kept, ...result.ports];
    }

    const newNode: DeviceNode = {
      id: nextNodeId(),
      type: "device",
      position,
      // stampNewDevice: new placements size themselves to their labels (#418); files
      // saved before the flag existed load without it and keep the standard width.
      data: stampNewDevice({
        label: template.label,
        deviceType: template.deviceType,
        ports,
        color,
        ...(headerColor ? { headerColor } : {}),
        baseLabel: template.label,
        model: template.label,
        ...(template.shortName ? { shortName: template.shortName } : {}),
        ...(template.id ? { templateId: template.id } : {}),
        ...(template.version ? { templateVersion: template.version } : {}),
        ...(template.manufacturer ? { manufacturer: template.manufacturer } : {}),
        ...(template.modelNumber ? { modelNumber: template.modelNumber } : {}),
        ...(template.referenceUrl ? { referenceUrl: template.referenceUrl } : {}),
        ...(template.installCable ? { installCable: template.installCable } : {}),
        ...(template.installNotes ? { installNotes: template.installNotes } : {}),
        ...(template.planSymbol ? { planSymbol: { ...template.planSymbol } } : {}),
        ...(template.speakerLoad ? { speakerLoad: { ...template.speakerLoad } } : {}),
        ...(template.ampLoad ? { ampLoad: { ...template.ampLoad } } : {}),
        ...(template.category ? { category: template.category } : {}),
        ...(template.powerDrawW != null ? { powerDrawW: template.powerDrawW } : {}),
        ...(template.powerCapacityW != null ? { powerCapacityW: template.powerCapacityW } : {}),
        ...(template.voltage ? { voltage: template.voltage } : {}),
        ...(template.poeBudgetW != null ? { poeBudgetW: template.poeBudgetW } : {}),
        ...(template.poeDrawW != null ? { poeDrawW: template.poeDrawW } : {}),
        ...(template.unitCost != null ? { unitCost: template.unitCost } : {}),
        ...(template.thermalBtuh != null ? { thermalBtuh: template.thermalBtuh } : {}),
        ...(template.searchTerms?.length ? { searchTerms: [...template.searchTerms] } : {}),
        ...(template.heightMm != null ? { heightMm: template.heightMm } : {}),
        ...(template.widthMm != null ? { widthMm: template.widthMm } : {}),
        ...(template.depthMm != null ? { depthMm: template.depthMm } : {}),
        ...(template.weightKg != null ? { weightKg: template.weightKg } : {}),
        ...(template.rackForm ? { rackForm: template.rackForm } : {}),
        ...(template.hostname ? { hostname: template.hostname } : {}),
        ...(hiddenPorts && hiddenPorts.length > 0 ? { hiddenPorts } : {}),
        ...(template.isVenueProvided ? { isVenueProvided: true } : {}),
        ...(template.deviceType === "cable-accessory" ? { isCableAccessory: true } : {}),
        ...(template.deviceType === "cable-accessory" &&
          template.ports.some((p) => p.isMulticable && p.connectorType === "none")
          ? { integratedWithCable: true }
          : {}),
        ...(installedSlots && installedSlots.length > 0 ? { slots: installedSlots } : {}),
        // Aux data: carry template's rows, or seed a default {{deviceType}} header row so
        // new placements match the unified aux-data model from schema v27.
        ...(template.auxiliaryData?.length
          ? { auxiliaryData: template.auxiliaryData.map((r) => ({ ...r })) }
          : { auxiliaryData: [{ text: "{{deviceType}}", position: "header" as const }] }),
      }),
    };
    set({ nodes: renumberNodes([...get().nodes, newNode]) });
    get().saveToLocalStorage();

    // A card the template itself names (a slot's default, or one saved into a sub-slot) that
    // isn't in the library or your templates any more — a deleted custom card, or a template
    // from a newer library. Say so rather than leave an unexplained empty slot. Library
    // templates are skipped: their dangling defaults are a library data problem, not yours.
    const named = missingCards.filter((m) => m.fromTemplate);
    if (named.length > 0 && !(template.id && getTemplateById(template.id))) {
      const list = named.slice(0, 3).map((m) => t("\"{card}\" for {slot}", { card: m.cardId, slot: m.slotLabel })).join(", ");
      const more = named.length > 3 ? " " + t("and {n} more", { n: named.length - 3 }) : "";
      get().addToast(
        named.length === 1
          ? t("{device}: couldn't find card {list}{more} — slot left empty", { device: template.label, list, more })
          : t("{device}: couldn't find card {list}{more} — slots left empty", { device: template.label, list, more }),
        "info",
      );
    }
  },

  removeSelected: () => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const selectedNodeIds = new Set(
      state.nodes.filter((n) => n.selected).map((n) => n.id),
    );
    const selectedEdgeIds = new Set(
      state.edges.filter((e) => e.selected).map((e) => e.id),
    );

    // A connection through a hidden adapter is drawn as ONE connection — the adapter and
    // its far leg render as nothing. Deleting any part of that run (either leg, either
    // stub half of a stubbed leg, or the device at either end) must take the whole run:
    // adapter + both legs, or the far leg stays behind on an invisible adapter, still
    // holding its port so nothing can be plugged back in (#426). Only an adapter wired
    // exactly inline (two legs) cascades — a custom adapter with a third connection
    // keeps it, loses just the deleted leg, and is drawn again by the both-sides rule.
    // Cascaded adapters join the selected set below, so every reconciler (stub pairs,
    // waypoints, bundles, hops, rack placements) treats them as deleted devices.
    const cascadeCandidates = new Map<string, string[]>();
    for (const id of resolveHiddenAdapterIds(state.nodes, state.hideAdapters, state.edges)) {
      if (selectedNodeIds.has(id)) continue;
      const legIds = state.edges.filter((e) => e.source === id || e.target === id).map((e) => e.id);
      if (legIds.length === 2) cascadeCandidates.set(id, legIds);
    }
    const cascadedAdapterIds = new Set<string>();

    // Un-parent children of deleted rooms
    const deletedRoomIds = new Set(
      state.nodes
        .filter((n) => n.type === "room" && selectedNodeIds.has(n.id))
        .map((n) => n.id),
    );

    // Capture selected waypoint nodes — their indices will be spliced out of the
    // owning edge's manualWaypoints below before reconciliation re-spawns the rest.
    const selectedWaypoints = state.nodes.filter(
      (n) => n.type === "waypoint" && n.selected,
    ) as import("./types").WaypointNode[];

    // Build a map for absolute position resolution (needed for multi-level nesting)
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    function computeAbsolutePos(nId: string): { x: number; y: number } {
      const n = nodeMap.get(nId);
      if (!n) return { x: 0, y: 0 };
      if (!n.parentId) return n.position;
      const p = computeAbsolutePos(n.parentId);
      return { x: n.position.x + p.x, y: n.position.y + p.y };
    }

    // One deletion pass: drop selected edges and every edge on a deleted device, then
    // heal stub pairs. Repeated until no hidden inline adapter has lost a leg — each
    // cascaded adapter can strand a stub pair or the next hidden adapter in a chain.
    const deletionPass = () => {
      // Also remove edges connected to deleted nodes (excluding waypoint nodes —
      // a waypoint's source/target relationship doesn't exist; they're floating).
      const deletedConnectingNodes = new Set(
        [...selectedNodeIds].filter((id) => {
          const n = nodeMap.get(id);
          return n && n.type !== "waypoint";
        }),
      );
      const survivingEdges = state.edges.filter(
        (e) =>
          !selectedEdgeIds.has(e.id) &&
          !deletedConnectingNodes.has(e.source) &&
          !deletedConnectingNodes.has(e.target),
      );

      // Splice manualWaypoints entries for each selected waypoint node so their
      // indices vanish from the canonical store. Waypoints belonging to deleted
      // edges are dropped wholesale by reconcileWaypointNodes below.
      const edgesAfterSplice = spliceWaypointsForRemovedNodes(survivingEdges, selectedWaypoints);

      const remainingNodes = state.nodes
        .filter((n) => !n.selected && !cascadedAdapterIds.has(n.id))
        .map((n) => {
          if (n.parentId && deletedRoomIds.has(n.parentId)) {
            // Convert to absolute position — walk the full parent chain
            return {
              ...n,
              parentId: undefined,
              extent: undefined,
              position: computeAbsolutePos(n.id),
            };
          }
          return n;
        });

      // Deleting ONE leg of a stubbed connection (or one of its two tags) leaves the other
      // half behind rendering "?" — drop the whole link instead (#318). This runs before
      // every other reconciler below so they all see the final node/edge lists; run last it
      // would leave path handles, bundle membership and hops behind for the cascaded leg.
      return reconcileStubPairs(remainingNodes, edgesAfterSplice);
    };

    let stubHealed = deletionPass();
    for (;;) {
      const kept = new Set(stubHealed.edges.map((e) => e.id));
      let grew = false;
      for (const [id, legIds] of cascadeCandidates) {
        if (cascadedAdapterIds.has(id) || legIds.every((l) => kept.has(l))) continue;
        cascadedAdapterIds.add(id);
        selectedNodeIds.add(id);
        grew = true;
      }
      if (!grew) break;
      stubHealed = deletionPass();
    }

    // Cascade-remove text stubs (#196) whose anchor device was deleted — they carry no
    // edge, so the edge-based orphan pruning above never touches them.
    const survivingNodeIds = new Set(stubHealed.nodes.map((n) => n.id));
    const remainingNodesPruned = stubHealed.nodes.filter(
      (n) => n.type !== "text-stub" || survivingNodeIds.has((n.data as import("./types").TextStubData).anchorNodeId),
    );

    // Cascade-remove rack placements and floorplan symbols for deleted devices;
    // clear room links for deleted rooms
    const pages = state.pages.length > 0 && selectedNodeIds.size > 0
      ? state.pages.map((page): SchematicPage => {
          if (page.type === "floorplan") {
            return { ...page, symbols: page.symbols.filter((sym) => !sym.deviceNodeId || !selectedNodeIds.has(sym.deviceNodeId)) };
          }
          if (page.type !== "rack-elevation") return page;
          return {
            ...page,
            placements: page.placements.filter((p) => !selectedNodeIds.has(p.deviceNodeId)),
            racks: page.racks.map((r) =>
              r.linkedRoomId && deletedRoomIds.has(r.linkedRoomId)
                ? { ...r, linkedRoomId: undefined }
                : r
            ),
          };
        })
      : state.pages;

    // Notify user if rack placements or floorplan symbols were removed
    if (pages !== state.pages) {
      const elevPages = (ps: SchematicPage[]) => ps.filter((p): p is RackElevationPage => p.type === "rack-elevation");
      const removedCount = elevPages(state.pages).reduce((sum, p) => sum + p.placements.length, 0) -
        elevPages(pages).reduce((sum, p) => sum + p.placements.length, 0);
      if (removedCount > 0) {
        const forDevices = selectedNodeIds.size > 1 ? t("deleted devices") : t("a deleted device");
        get().addToast(
          removedCount === 1
            ? t("Removed 1 rack placement for {devices}", { devices: forDevices })
            : t("Removed {n} rack placements for {devices}", { n: removedCount, devices: forDevices }),
          "info",
        );
      }
      const planPages = (ps: SchematicPage[]) => ps.filter((p): p is FloorplanPage => p.type === "floorplan");
      const removedSymbols = planPages(state.pages).reduce((sum, p) => sum + p.symbols.length, 0) -
        planPages(pages).reduce((sum, p) => sum + p.symbols.length, 0);
      if (removedSymbols > 0) {
        const forDevices = selectedNodeIds.size > 1 ? t("deleted devices") : t("a deleted device");
        get().addToast(
          removedSymbols === 1
            ? t("Removed 1 floorplan symbol for {devices}", { devices: forDevices })
            : t("Removed {n} floorplan symbols for {devices}", { n: removedSymbols, devices: forDevices }),
          "info",
        );
      }
    }

    // After deleting nodes/edges, waypoint node ids may be stale (indices shifted
    // or owning edges removed). Reconcile against the new canonical edges.
    const reconciledNodes = reconcileWaypointNodes(remainingNodesPruned, stubHealed.edges);

    // Purge any pairwise distances referencing a deleted room (#146).
    let nextDistances = state.roomDistances;
    if (state.roomDistances && deletedRoomIds.size > 0) {
      const filtered: Record<string, number> = {};
      for (const [key, value] of Object.entries(state.roomDistances)) {
        const [a, b] = key.split("|");
        if (!deletedRoomIds.has(a) && !deletedRoomIds.has(b)) {
          filtered[key] = value;
        }
      }
      nextDistances = Object.keys(filtered).length > 0 ? filtered : undefined;
    }

    // Deleting members may drop a bundle below 2 — GC dangling membership + empty bundles.
    const gc = gcBundles(stubHealed.edges, state.bundles);
    // Drop junction anchors orphaned by a dissolved bundle (and re-heal a live bundle whose
    // anchor was itself in the deleted selection).
    const healedNodes = reconcileBundleJunctions(reconciledNodes, gc.edges);
    // Deleting a patch panel orphans any hops routed through it — strip them so
    // schedules and the patch view never chase a dead node id.
    const edgesAfterHopStrip = stripDeadHops(gc.edges, selectedNodeIds);

    set({
      nodes: renumberNodes(healedNodes),
      edges: edgesAfterHopStrip,
      bundles: gc.bundles,
      pages,
      ...(nextDistances !== state.roomDistances ? { roomDistances: nextDistances } : {}),
    });
    get().saveToLocalStorage();
    return {
      removedStubLinks: stubHealed.removedLinks,
      ...(cascadedAdapterIds.size > 0 ? { removedHiddenAdapters: cascadedAdapterIds.size } : {}),
    };
  },

  deleteNode: (nodeId: string) => {
    // Select only this node, deselect everything else, then removeSelected
    set({
      nodes: get().nodes.map((n) => ({ ...n, selected: n.id === nodeId })),
      edges: get().edges.map((e) => ({ ...e, selected: false })),
    });
    get().removeSelected();
  },

  moveDevice: (nodeId, position) => {
    const state = get();
    if (!state.nodes.some((n) => n.id === nodeId)) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    // #182: keep the moved device's tags glued to it — the same helper both drag-stop
    // paths call, so an MCP move_device behaves like a drag (#346).
    const settled = settleTagsAfterMove(state.nodes, state.edges, new Set([nodeId])) ?? state.nodes;
    set({
      nodes: settled.map((n) => (n.id === nodeId ? { ...n, position } : n)),
    });
    get().saveToLocalStorage();
  },

  deleteConnection: (connectionId: string) => {
    const state = get();
    if (!state.edges.some((e) => e.id === connectionId)) return { removedStubLinks: 0 };
    // Select only this edge, deselect everything else, then removeSelected — the same
    // path the UI uses, so undo, bundle GC, junction + waypoint reconciliation all run.
    set({
      nodes: state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
      edges: state.edges.map((e) => ({ ...e, selected: e.id === connectionId })),
    });
    return get().removeSelected();
  },

  reconnectConnectionEnd: (oldEdge: Edge, newConnection: Connection) => {
    const state = get();
    // reconnectEdge is a no-op for an edge that is already gone — bail before the
    // snapshot rather than leave a dead undo step behind.
    if (!state.edges.some((e) => e.id === oldEdge.id)) return "none";
    // A stub tag is not a port: dropping the TAG end on one would leave the tag with no
    // leg and render "?" at both ends of the link (#318). The device end of a stub leg
    // is a true end and re-routes like any other — the pair keeps its linkedConnectionId,
    // so both tags stay whole and re-derive their text from the new endpoint.
    const tagId = stubTagEndOf(oldEdge, state.nodes);
    if (tagId && newConnection.source !== tagId && newConnection.target !== tagId) {
      return "stub-label-end";
    }
    pushUndo({ nodes: state.nodes, edges: state.edges });
    // Keep the existing connection id (shouldReplaceId: false). Cable IDs, path handles
    // and patch hops are all keyed by it, and React Flow's default regenerates the id
    // from the new endpoints, silently orphaning every one of them.
    const updated = reconnectEdge(oldEdge, newConnection, state.edges, { shouldReplaceId: false });
    // A stub tag exists to sit beside its port, so moving the leg's device end takes the
    // tag along — clearing `placed` re-runs the same one-shot auto-place a device move
    // uses (#182), which re-anchors the box and its l/r handle to the new port. A tag the
    // user has dragged into place keeps that position, as it does on a device move.
    let nodes = state.nodes;
    if (tagId) {
      nodes = state.nodes.map((n) => {
        if (n.id !== tagId || n.type !== "stub-label") return n;
        const d = n.data as import("./types").StubLabelData;
        return d.userMoved || d.placed !== true ? n : { ...n, data: { ...d, placed: false } };
      });
    }
    set({ edges: updated as ConnectionEdge[], ...(nodes === state.nodes ? {} : { nodes }) });
    get().saveToLocalStorage();
    warnNewExclusiveConflicts(state.edges);
    return "reconnected";
  },

  disconnectConnectionEnd: (edgeId: string, draggedEndNodeId: string | null) => {
    const state = get();
    const edge = state.edges.find((e) => e.id === edgeId);
    if (!edge) return "none";
    // Releasing a stub TAG over empty space is always a fumble — the tag's handles are
    // not connectable, so that drag could never have landed anywhere (#318).
    const tagId = stubTagEndOf(edge, state.nodes);
    if (tagId && draggedEndNodeId === tagId) return "stub-label-end";
    // Everything else disconnects: the same path Delete takes, so a stub leg drops its
    // partner leg and both tags via reconcileStubPairs, and waypoint / bundle / junction
    // reconciliation all run. removeSelected pushes the single undo step — but only after
    // deleteConnection has rewritten every selection flag to isolate this edge, so hand it
    // the pre-drag state to snapshot instead; otherwise one Ctrl+Z brings the connection
    // back selected, with the user's own selection gone, primed for the next Delete.
    get().setPendingUndoSnapshot();
    get().deleteConnection(edgeId);
    return "deleted";
  },

  deleteNodeAndChildren: (nodeId: string) => {
    // Collect all descendants recursively (handles nested subrooms)
    const nodes = get().nodes;
    const toDelete = new Set<string>([nodeId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const n of nodes) {
        if (!toDelete.has(n.id) && n.parentId && toDelete.has(n.parentId)) {
          toDelete.add(n.id);
          changed = true;
        }
      }
    }
    set({
      nodes: nodes.map((n) => ({ ...n, selected: toDelete.has(n.id) })),
      edges: get().edges.map((e) => ({ ...e, selected: false })),
    });
    get().removeSelected();
  },

  copySelected: () => {
    const state = get();
    // Waypoint nodes are derived from edge.data.manualWaypoints, and bundle-junction
    // anchors are healed from bundle membership. Excluding both here keeps the clipboard
    // small and lets paste re-spawn them fresh (with re-keyed ids / the remapped bundle)
    // via reconcileWaypointNodes / reconcileBundleJunctions.
    const isDerived = (n: SchematicNode) => n.type === "waypoint" || n.type === "bundle-junction";
    const ids = new Set(state.nodes.filter((n) => n.selected && !isDerived(n)).map((n) => n.id));
    // A text stub copied without its device would paste anchored to the ORIGINAL device,
    // its leader line spanning the whole offset — leave it out, like a connection with one
    // end outside the selection.
    for (const n of state.nodes) {
      if (n.type === "text-stub" && ids.has(n.id) && !ids.has((n.data as import("./types").TextStubData).anchorNodeId)) {
        ids.delete(n.id);
      }
    }
    if (ids.size === 0) return;

    // A room whose contents are all being copied comes along with them (#395). Select All
    // never selects rooms, so without this a full-schematic paste had no rooms and its
    // devices had nowhere to belong. Nested rooms bubble up: once a sub-room is in, its
    // parent may now have every child in too. The selection itself is untouched, so
    // Delete after Ctrl+A still leaves the rooms.
    //
    // Only when the selection spans more than one room, though. A selection confined to one
    // room — all of its devices, or the single device it holds — is the ordinary "make more
    // of these" gesture: those copies paste as devices and land back in that room (or
    // wherever they fall) by the enclosing-room rule, instead of spawning a duplicate room.
    // Confinement is by top-level room, so a sub-room's devices inside one building stay
    // a within-room duplicate too. An explicitly selected room is always copied.
    const byId = new Map(state.nodes.map((n) => [n.id, n]));
    const topRoomOf = (n: SchematicNode): string | null => {
      let top: string | null = n.type === "room" ? n.id : null;
      const seen = new Set<string>([n.id]);
      let pid = n.parentId;
      while (pid && !seen.has(pid)) {
        seen.add(pid);
        const p = byId.get(pid);
        if (!p) break;
        if (p.type === "room") top = p.id;
        pid = p.parentId;
      }
      return top;
    };
    const topRooms = new Set<string | null>();
    for (const id of ids) topRooms.add(topRoomOf(byId.get(id)!));
    const confinedToOneRoom = topRooms.size === 1 && !topRooms.has(null);
    const childrenOf = new Map<string, SchematicNode[]>();
    for (const n of state.nodes) {
      if (!n.parentId || isDerived(n)) continue;
      const list = childrenOf.get(n.parentId) ?? [];
      list.push(n);
      childrenOf.set(n.parentId, list);
    }
    for (let changed = !confinedToOneRoom; changed; ) {
      changed = false;
      for (const n of state.nodes) {
        if (n.type !== "room" || ids.has(n.id)) continue;
        const kids = childrenOf.get(n.id);
        if (kids?.length && kids.every((k) => ids.has(k.id))) {
          ids.add(n.id);
          changed = true;
        }
      }
    }
    // Store order: React Flow needs parents before children, and paste preserves it.
    const selectedNodes = state.nodes.filter((n) => ids.has(n.id));

    const connectedEdges = state.edges.filter(
      (e) => ids.has(e.source) && ids.has(e.target),
    );

    // Compute bounding box height of selection, in ABSOLUTE canvas coordinates — a device
    // inside a room stores a room-relative position, so mixing the two (Select All spans
    // devices in several rooms plus loose ones) under-measured the selection and the paste
    // landed on top of the originals, its wiring tangled into theirs (#395).
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of selectedNodes) {
      const h = n.measured?.height ?? (n.style?.height as number | undefined) ?? (n.type === "device" ? estimateDeviceHeight(n) : 48);
      const y = getAbsolutePosition(n.id, nodeMap).y;
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y + h);
    }

    // A node whose parent is copied too keeps its room-relative position and parentId.
    // Every other node is stored at its ABSOLUTE position with no parent: the paste must
    // never land under a room that isn't itself pasted (it would sit outside that room's
    // box yet still move with it), and paste re-picks membership from where it lands.
    const clipNodes = selectedNodes.map((n) => {
      const c = structuredClone(n);
      if (c.parentId && !ids.has(c.parentId)) {
        c.position = { ...getAbsolutePosition(n.id, nodeMap) };
        delete c.parentId;
        delete c.extent;
      }
      return c;
    });

    // Bundle meta rides in the clipboard, so a later paste still has the label and trunk
    // even if the original bundle was ungrouped meanwhile, and each paste's trunk can be
    // advanced like the waypoints are.
    const clipBundles: Record<string, BundleMeta> = {};
    for (const e of connectedEdges) {
      const b = e.data?.bundleId;
      if (b && state.bundles[b] && !clipBundles[b]) clipBundles[b] = structuredClone(state.bundles[b]);
    }

    clipboard = {
      nodes: clipNodes,
      edges: connectedEdges.map((e) => structuredClone(e)),
      bundles: clipBundles,
      boundsHeight: maxY - minY,
    };
  },

  hasClipboard: () => Boolean(clipboard && clipboard.nodes.length > 0),
  pasteClipboard: (at) => {
    if (!clipboard || clipboard.nodes.length === 0) return;
    const state = get();

    // Build old ID → new ID mapping for nodes and ports
    const nodeIdMap = new Map<string, string>();
    // Stubbed connections are identified by a shared linkedConnectionId across
    // their stub-leg edges and stub-label nodes. Re-key it per pasted connection
    // so the copy is independent of the original — otherwise collapsing one stub
    // would delete both, and labels would resolve through the wrong partner.
    const linkIdMap = new Map<string, string>();
    const remapLink = (oldLink: string): string => {
      let v = linkIdMap.get(oldLink);
      if (!v) {
        v = newLinkedConnectionId();
        linkIdMap.set(oldLink, v);
      }
      return v;
    };
    // Bundles are likewise re-keyed per paste so the copy is an independent bundle.
    const bundleIdMap = new Map<string, string>();
    const remapBundle = (oldId: string): string => {
      let v = bundleIdMap.get(oldId);
      if (!v) {
        v = newBundleId();
        bundleIdMap.set(oldId, v);
      }
      return v;
    };

    // A node whose parent (room) is in the clipboard too rides along inside the pasted
    // parent: it is reparented and keeps its relative position, because the parent already
    // carries the offset. Everything else was stored at its absolute position with no
    // parent (copySelected), moves by the offset, and gets its room picked from where it
    // lands below.
    const clipIds = new Set(clipboard.nodes.map((n) => n.id));
    const ridesParent = (n: SchematicNode) => !!n.parentId && clipIds.has(n.parentId);
    let offset = { x: 0, y: clipboard.boundsHeight + PASTE_GAP };
    if (at) {
      const free = clipboard.nodes.filter((n) => !ridesParent(n));
      const minX = Math.min(...free.map((n) => n.position.x));
      const minY = Math.min(...free.map((n) => n.position.y));
      if (Number.isFinite(minX) && Number.isFinite(minY)) offset = { x: at.x - minX, y: at.y - minY };
    }
    const shiftPoint = (p: { x: number; y: number }) => ({ x: p.x + offset.x, y: p.y + offset.y });

    // Pass 1: new ids for every node, and fresh port ids per device. Port ids are only
    // unique WITHIN a device, so each device gets its own old → new map, and a connection's
    // handle is resolved against the map of the device it actually ends on.
    const portMaps = new Map<string, Map<string, string>>();
    const clonedPorts = new Map<string, Port[]>();
    for (const n of clipboard.nodes) {
      nodeIdMap.set(n.id, n.type === "room" ? nextRoomId() : nextNodeId());
      if (n.type === "device") {
        const oldPorts = (n.data as DeviceData).ports;
        const newPorts = clonePorts(oldPorts);
        portMaps.set(n.id, new Map(oldPorts.map((p, i) => [p.id, newPorts[i].id])));
        clonedPorts.set(n.id, newPorts);
      }
    }
    const remapPortId = (oldNodeId: string, portId: string): string =>
      portMaps.get(oldNodeId)?.get(portId) ?? portId;
    // A handle is the bare port id, or — on bidirectional and passthrough ports — the port
    // id plus a face suffix ("-in"/"-out"/"-rear"/"-front"). Match exactly first (plenty of
    // real port ids end in those tokens, #355), then remap the stripped port id and put the
    // face suffix back. Without the second step every pasted connection on a switch port or
    // a patch panel kept the ORIGINAL device's handle id — one the pasted device doesn't
    // have — so the copy's wiring never resolved onto the copy (#395).
    const remapHandle = (oldNodeId: string, handle: string | null | undefined) => {
      if (!handle) return handle;
      const map = portMaps.get(oldNodeId);
      if (!map) return handle;
      const exact = map.get(handle);
      if (exact) return exact;
      const base = strippedHandleId(handle);
      const mapped = base === undefined ? undefined : map.get(base);
      return mapped ? mapped + handle.slice(base!.length) : handle;
    };

    // Pass 2: build the pasted nodes.
    const pastedNodes: SchematicNode[] = clipboard.nodes.map((n) => {
      const newId = nodeIdMap.get(n.id)!;
      const placement = ridesParent(n)
        ? { position: { ...n.position }, parentId: nodeIdMap.get(n.parentId!)! }
        : { position: shiftPoint(n.position) };
      if (n.type === "device") {
        const deviceData = n.data as DeviceData;
        const portMap = portMaps.get(n.id)!;
        const newPorts = clonedPorts.get(n.id)!;
        for (const p of newPorts) {
          if (p.normalledTo) p.normalledTo = portMap.get(p.normalledTo) ?? p.normalledTo;
        }
        const remappedHidden = deviceData.hiddenPorts?.length
          ? deviceData.hiddenPorts
              .map((id) => portMap.get(id) ?? id)
              .filter((id) => newPorts.some((p) => p.id === id))
          : undefined;
        return {
          ...n,
          id: newId,
          ...placement,
          selected: true,
          data: {
            ...deviceData,
            ports: newPorts,
            hiddenPorts: remappedHidden && remappedHidden.length > 0 ? remappedHidden : undefined,
            // Expansion-card bookkeeping lists the ports each card owns; on the copy they
            // must be the copy's own ports, or a card swap/remove on it misses them.
            ...(deviceData.slots
              ? { slots: deviceData.slots.map((s) => ({ ...s, portIds: s.portIds.map((id) => portMap.get(id) ?? id) })) }
              : {}),
          },
        } as DeviceNode;
      }
      if (n.type === "stub-label") {
        const sd = n.data as import("./types").StubLabelData;
        return {
          ...n,
          id: newId,
          ...placement,
          selected: true,
          data: { ...sd, linkedConnectionId: remapLink(sd.linkedConnectionId) },
        };
      }
      if (n.type === "room") {
        // The copy is a new room: it keeps the source's look and lock state, but not its
        // link to an equipment rack — that rack belongs to the original room.
        const { linkedRackPageId: _omitPage, linkedRackId: _omitRack, ...rd } = n.data as import("./types").RoomData;
        return { ...n, id: newId, ...placement, selected: !rd.locked, data: rd } as SchematicNode;
      }
      if (n.type === "text-stub") {
        const td = n.data as import("./types").TextStubData;
        // A text stub copied together with its device annotates the pasted device's port.
        const data = nodeIdMap.has(td.anchorNodeId)
          ? { ...td, anchorNodeId: nodeIdMap.get(td.anchorNodeId)!, anchorPortId: remapPortId(td.anchorNodeId, td.anchorPortId) }
          : td;
        return { ...n, id: newId, ...placement, selected: true, data } as SchematicNode;
      }
      return {
        ...n,
        id: newId,
        ...placement,
        selected: true,
      } as SchematicNode;
    });

    const existingEdges = ensureUniqueEdgeIds(state.edges);
    const pastedEdges: ConnectionEdge[] = [];
    for (const e of clipboard.edges) {
      let data = e.data;
      if (data?.linkedConnectionId) data = { ...data, linkedConnectionId: remapLink(data.linkedConnectionId) };
      if (data?.bundleId) data = { ...data, bundleId: remapBundle(data.bundleId) };
      // Manual waypoints are absolute canvas points: they move with the pasted devices, or
      // the copy's wiring is routed back up through the original's bends.
      if (data?.manualWaypoints?.length) data = { ...data, manualWaypoints: data.manualWaypoints.map(shiftPoint) };
      // A pasted connection is a NEW physical cable — it must get its own cable ID,
      // not inherit the original's (IDs are permanent and label-printable).
      if (data?.cableId) {
        const { cableId: _omitCableId, ...rest } = data;
        data = rest;
      }
      // Patch assignments are per-physical-port — a pasted duplicate would double-book
      // the same panel ports. The copy starts unpatched.
      if (data?.patchHops || data?.patchSegments) {
        const { patchHops: _omitHops, patchSegments: _omitSegs, ...rest } = data;
        data = rest;
      }
      pastedEdges.push({
        ...e,
        id: nextEdgeId([...existingEdges, ...pastedEdges]),
        source: nodeIdMap.get(e.source) ?? e.source,
        target: nodeIdMap.get(e.target) ?? e.target,
        sourceHandle: remapHandle(e.source, e.sourceHandle),
        targetHandle: remapHandle(e.target, e.targetHandle),
        data,
      });
    }

    // A stubbed connection copied with only one of its devices arrives as one leg plus its
    // tags — a half-link that renders "?". Drop it, the same way a plain connection with one
    // end outside the selection isn't copied. Only the pasted set is checked: its links are
    // re-keyed, so nothing pasted can complete (or break) an original's.
    const { nodes: newNodes, edges: newEdges } = reconcileStubPairs(pastedNodes, pastedEdges);
    // Nothing survived (e.g. only the tags of a stubbed connection were copied): no paste,
    // and no empty undo step.
    if (newNodes.length === 0) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });

    // Deselect existing nodes/edges, add pasted ones as selected
    let mergedNodes = [
      ...state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
      ...newNodes,
    ];
    // Room membership for every pasted node that didn't ride a pasted parent: the same
    // geometric rule as a drag-stop reparent (smallest room containing its centre), so it
    // lands in whatever room it is actually inside — a pasted one, an existing one — or none.
    {
      const mergedMap = new Map(mergedNodes.map((n) => [n.id, n]));
      const updates = new Map<string, { parentId: string; position: { x: number; y: number } }>();
      for (const n of newNodes) {
        if (n.parentId) continue;
        const c = nodeCenterFromAbsolute(n, n.position);
        const room = findBestEnclosingRoom(n.id, n.type === "room", c.x, c.y, mergedNodes, mergedMap);
        if (!room) continue;
        const roomAbs = getAbsolutePosition(room.id, mergedMap);
        updates.set(n.id, { parentId: room.id, position: { x: n.position.x - roomAbs.x, y: n.position.y - roomAbs.y } });
      }
      if (updates.size > 0) {
        mergedNodes = sortNodesParentFirst(mergedNodes.map((n) => {
          const u = updates.get(n.id);
          return u ? ({ ...n, ...u } as SchematicNode) : n;
        }));
      }
    }
    const mergedEdges = [
      ...existingEdges.map((e) => (e.selected ? { ...e, selected: false } : e)),
      ...newEdges,
    ];
    // Clone BundleMeta for each remapped bundle, then GC any pasted bundle that ended up
    // with <2 members (e.g. only some members were copied) — dropping both the empty
    // bundle and the now-dangling bundleId on its lone pasted edge. A dragged trunk
    // override is absolute too, so it moves with the copy like the waypoints do.
    let finalEdges = mergedEdges;
    let finalBundles = state.bundles;
    if (bundleIdMap.size > 0) {
      const cloned: Record<string, BundleMeta> = { ...state.bundles };
      // Cloned from the clipboard's snapshot, not the live bundle: the label survives the
      // original being ungrouped, and the trunk is the one advanced for THIS paste.
      for (const [oldId, newId] of bundleIdMap) {
        const meta = clipboard.bundles[oldId];
        cloned[newId] = {
          ...(meta ?? {}),
          id: newId,
          ...(meta?.trunkWaypoints ? { trunkWaypoints: meta.trunkWaypoints.map(shiftPoint) } : {}),
        };
      }
      const gc = gcBundles(mergedEdges, cloned);
      finalEdges = gc.edges;
      finalBundles = gc.bundles;
    }
    // Pasted edges may carry manualWaypoints; spawn fresh waypoint nodes for them. Pasted
    // bundles (remapped ids) get fresh break-in/out anchors via reconcileBundleJunctions.
    set({
      nodes: renumberNodes(reconcileBundleJunctions(reconcileWaypointNodes(mergedNodes, finalEdges), finalEdges)),
      edges: finalEdges,
      ...(finalBundles !== state.bundles ? { bundles: finalBundles } : {}),
    });

    // Update clipboard positions so repeated paste keeps offsetting — by the same rule as
    // above: a node riding a copied parent stays put relative to it.
    clipboard = {
      nodes: clipboard.nodes.map((n) => (ridesParent(n) ? n : { ...n, position: shiftPoint(n.position) })),
      edges: clipboard.edges.map((e) =>
        e.data?.manualWaypoints?.length
          ? { ...e, data: { ...e.data, manualWaypoints: e.data.manualWaypoints.map(shiftPoint) } }
          : e,
      ),
      bundles: Object.fromEntries(
        Object.entries(clipboard.bundles).map(([id, b]) => [
          id,
          b.trunkWaypoints ? { ...b, trunkWaypoints: b.trunkWaypoints.map(shiftPoint) } : b,
        ]),
      ),
      boundsHeight: clipboard.boundsHeight,
    };

    get().saveToLocalStorage();
  },

  alignSelectedNodes: (op) => {
    const state = get();
    const selected = state.nodes.filter((n) => n.selected);

    // Convert to absolute coordinates so alignment works across rooms.
    // Walk the full parent chain — nodes may live inside a rack inside a room.
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    const parentOffsets = new Map<string, { dx: number; dy: number }>();
    const absSelected = selected.map((n) => {
      let dx = 0;
      let dy = 0;
      let pid: string | undefined = n.parentId;
      while (pid) {
        const parent = nodeMap.get(pid);
        if (!parent) break;
        dx += parent.position.x;
        dy += parent.position.y;
        pid = parent.parentId;
      }
      parentOffsets.set(n.id, { dx, dy });
      if (dx === 0 && dy === 0) return n;
      return { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } };
    });

    const raw = computeAlignment(absSelected, op);
    if (raw.size === 0) return;
    const resolved = resolveAlignmentOverlaps(absSelected, raw, op);
    if (resolved.size === 0) return;

    // Convert back to parent-relative coordinates
    const updates = new Map<string, { x: number; y: number }>();
    for (const [id, pos] of resolved) {
      const off = parentOffsets.get(id)!;
      updates.set(id, { x: pos.x - off.dx, y: pos.y - off.dy });
    }

    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) => {
        const pos = updates.get(n.id);
        return pos ? { ...n, position: pos } : n;
      }),
    });
    get().saveToLocalStorage();
  },

  isValidConnection: (connection) => {
    const state = get();
    return validateConnection(state.nodes, state.edges, connection, _reconnectingEdgeId);
  },

  explainConnectionRefusal: (connection) => {
    const state = get();
    return connectionRefusal(state.nodes, state.edges, connection, _reconnectingEdgeId);
  },

  connectOrExplain: (connection, opts) => {
    const before = get();
    const refusal = before.explainConnectionRefusal(connection);
    before.onConnect(connection);
    if (!refusal) return;
    // onConnect still acts on some refusals: a signal mismatch auto-inserts an adapter
    // or opens the adapter dialog. Only a drop that changed nothing needs explaining.
    const after = get();
    const dialogOpened = !!after.pendingIncompatibleConnection &&
      after.pendingIncompatibleConnection !== before.pendingIncompatibleConnection;
    if (dialogOpened || after.edges !== before.edges) return;
    after.addToast(opts?.rerouting ? `${t("Can't re-route to that port.")} ${refusal.message}` : refusal.message, "error");
  },

  updateDeviceLabel: (nodeId, label) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: renumberNodes(state.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== "device") return n;
        return { ...n, data: { ...n.data, label, baseLabel: undefined } } as DeviceNode;
      })),
    });
    get().saveToLocalStorage();
  },

  batchUpdateDeviceLabels: (changes) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const changeMap = new Map(changes.map((c) => [c.nodeId, c.label]));
    set({
      nodes: renumberNodes(state.nodes.map((n) => {
        if (n.type !== "device") return n;
        const label = changeMap.get(n.id);
        if (label === undefined) return n;
        return { ...n, data: { ...n.data, label, baseLabel: undefined } } as DeviceNode;
      })),
    });
    get().saveToLocalStorage();
  },

  updateDeviceShortName: (nodeId, shortName) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const trimmed = shortName.trim();
    set({
      nodes: state.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== "device") return n;
        const next = { ...n.data } as DeviceData;
        if (trimmed) next.shortName = trimmed;
        else delete next.shortName;
        return { ...n, data: next } as DeviceNode;
      }),
    });
    get().saveToLocalStorage();
  },

  batchUpdateDeviceShortNames: (changes) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const changeMap = new Map(changes.map((c) => [c.nodeId, c.shortName.trim()]));
    set({
      nodes: state.nodes.map((n) => {
        if (n.type !== "device") return n;
        const v = changeMap.get(n.id);
        if (v === undefined) return n;
        const next = { ...n.data } as DeviceData;
        if (v) next.shortName = v;
        else delete next.shortName;
        return { ...n, data: next } as DeviceNode;
      }),
    });
    get().saveToLocalStorage();
  },

  updateDevice: (nodeId, data) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });

    // Diff old vs new ports to find removed port IDs
    const oldNode = state.nodes.find((n) => n.id === nodeId && n.type === "device");
    const oldPortIds = oldNode
      ? new Set((oldNode.data as DeviceData).ports.map((p) => p.id))
      : new Set<string>();
    const newPortIds = new Set(data.ports.map((p) => p.id));
    const removedPortIds = new Set([...oldPortIds].filter((id) => !newPortIds.has(id)));

    // Remove edges connected to removed ports FIRST so React Flow doesn't
    // reassign them to other handles when the node DOM updates
    if (removedPortIds.size > 0) {
      set({
        edges: state.edges.filter((e) => {
          const srcHandle = e.sourceHandle ?? "";
          const tgtHandle = e.targetHandle ?? "";
          if (e.source === nodeId && removedPortIds.has(srcHandle.replace(/-(in|out|rear|front)$/, ""))) return false;
          if (e.target === nodeId && removedPortIds.has(tgtHandle.replace(/-(in|out|rear|front)$/, ""))) return false;
          return true;
        }),
      });
    }

    // baseLabel means "this device is still auto-named"; a rename clears it so
    // renumberNodes stops owning the label. Only a rename — the editor saves every
    // other field through here too, and dropping baseLabel on those made swapDevice
    // read the device as user-renamed and keep the stale name (#333).
    const renamed = !oldNode || data.label !== (oldNode.data as DeviceData).label;
    const baseLabel = renamed ? undefined : (oldNode.data as DeviceData).baseLabel;

    set({
      nodes: renumberNodes(get().nodes.map((n) => {
        if (n.id !== nodeId || n.type !== "device") return n;
        return { ...n, data: { ...data, baseLabel } } as DeviceNode;
      })),
    });

    // Sync directAttach flag on connected edges when port DA changes
    const newPortMap = new Map(data.ports.map((p) => [p.id, p]));
    const currentEdges = get().edges;
    let edgesChanged = false;
    const syncedEdges = currentEdges.map((e) => {
      // Check if this edge connects to the updated device
      let portOnThisDevice: Port | undefined;
      if (e.source === nodeId) {
        const portId = e.sourceHandle?.replace(/-(in|out|rear|front)$/, "") ?? "";
        portOnThisDevice = newPortMap.get(portId);
      } else if (e.target === nodeId) {
        const portId = e.targetHandle?.replace(/-(in|out|rear|front)$/, "") ?? "";
        portOnThisDevice = newPortMap.get(portId);
      }
      if (!portOnThisDevice) return e;

      const shouldBeDA = portOnThisDevice.directAttach ?? false;
      const currentlyDA = e.data?.directAttach ?? false;
      if (shouldBeDA === currentlyDA) return e;

      edgesChanged = true;
      const nextData = {
        ...e.data!,
        directAttach: shouldBeDA || undefined,
      };
      return {
        ...e,
        data: nextData,
        style: {
          ...e.style,
          stroke: resolveEdgeStroke(nextData),
          strokeWidth: shouldBeDA ? 1 : 2,
        },
      };
    });
    if (edgesChanged) {
      set({ edges: syncedEdges });
    }

    // A connector/signal edit can strand existing connections in an invalid state —
    // surface them so the user can disconnect, adapt, or knowingly keep them (#306)
    if (oldNode) {
      const conflicts = findInvalidatedConnections(
        get().nodes,
        get().edges,
        nodeId,
        (oldNode.data as DeviceData).ports,
      );
      if (conflicts.length > 0) {
        set({ pendingPortEditConflicts: conflicts });
      }
    }

    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
  },

  patchDeviceData: (nodeId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== "device") return n;
        return { ...n, data: { ...n.data, ...patch } } as DeviceNode;
      }),
    });
    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
  },

  setDevicesFitWidth: (nodeIds, fit) => {
    const state = get();
    const ids = new Set(nodeIds);
    const targets = state.nodes.some((n) =>
      ids.has(n.id) && n.type === "device" && !!(n.data as DeviceData).fitWidth !== fit);
    if (!targets) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) => {
        if (!ids.has(n.id) || n.type !== "device") return n;
        const rest = { ...(n.data as DeviceData) };
        delete rest.fitWidth;
        return { ...n, data: fit ? { ...rest, fitWidth: true } : rest } as DeviceNode;
      }),
    });
    // The width change moves each device's right edge; right-side stub tags and the
    // manual waypoints nearest right-side handles move with it, in this undo step.
    settleFitWidthChanges(state.nodes);
    get().saveToLocalStorage();
  },

  batchPatchDeviceData: (changes) => {
    const state = get();
    if (changes.length === 0) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const changeMap = new Map(changes.map((c) => [c.nodeId, c.patch]));
    set({
      // renumberNodes because a patch may set baseLabel to (re)number a group.
      nodes: renumberNodes(state.nodes.map((n) => {
        if (n.type !== "device") return n;
        const patch = changeMap.get(n.id);
        if (!patch) return n;
        const merged = { ...n.data, ...patch } as DeviceData;
        for (const k of Object.keys(patch)) {
          if (patch[k] === undefined) delete merged[k];
        }
        return { ...n, data: merged } as DeviceNode;
      })),
    });
    get().saveToLocalStorage();
  },

  convertPortsToPassthrough: (nodeId, inputPortId, outputPortId, newPort) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const removedIds = new Set([inputPortId, outputPortId]);
    const newNodes = state.nodes.map((n) => {
      if (n.id !== nodeId || n.type !== "device") return n;
      const data = n.data as DeviceData;
      const insertAt = data.ports.findIndex((p) => removedIds.has(p.id));
      const newPorts = [
        ...data.ports.slice(0, insertAt).filter((p) => !removedIds.has(p.id)),
        newPort,
        ...data.ports.slice(insertAt).filter((p) => !removedIds.has(p.id)),
      ];
      return { ...n, data: { ...data, ports: newPorts } } as DeviceNode;
    });

    const newPortId = newPort.id;
    const newEdges = state.edges.map((e) => {
      if (e.source === nodeId && (e.sourceHandle === inputPortId || e.sourceHandle === `${inputPortId}-out`)) {
        return { ...e, sourceHandle: `${newPortId}-rear` };
      }
      if (e.target === nodeId && (e.targetHandle === inputPortId || e.targetHandle === `${inputPortId}-in`)) {
        return { ...e, targetHandle: `${newPortId}-rear` };
      }
      if (e.source === nodeId && (e.sourceHandle === outputPortId || e.sourceHandle === `${outputPortId}-out`)) {
        return { ...e, sourceHandle: `${newPortId}-front` };
      }
      if (e.target === nodeId && (e.targetHandle === outputPortId || e.targetHandle === `${outputPortId}-in`)) {
        return { ...e, targetHandle: `${newPortId}-front` };
      }
      return e;
    });

    set({ nodes: newNodes, edges: newEdges });
    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
  },

  convertAllPairsToPassthrough: (nodeId, conversions) => {
    if (conversions.length === 0) return;
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const inputToNew = new Map<string, string>();
    const outputToNew = new Map<string, string>();
    const newPortById = new Map<string, import("./types").Port>();
    for (const c of conversions) {
      inputToNew.set(c.inputPortId, c.newPort.id);
      outputToNew.set(c.outputPortId, c.newPort.id);
      newPortById.set(c.newPort.id, c.newPort);
    }

    const newNodes = state.nodes.map((n) => {
      if (n.id !== nodeId || n.type !== "device") return n;
      const data = n.data as DeviceData;
      const newPorts: import("./types").Port[] = [];
      for (const p of data.ports) {
        if (inputToNew.has(p.id)) {
          const replacement = newPortById.get(inputToNew.get(p.id)!);
          if (replacement) newPorts.push(replacement);
        } else if (outputToNew.has(p.id)) {
          // skip — its pair's input port already emitted the replacement
        } else {
          newPorts.push(p);
        }
      }
      return { ...n, data: { ...data, ports: newPorts } } as DeviceNode;
    });

    const newEdges = state.edges.map((e) => {
      if (e.source === nodeId && e.sourceHandle) {
        const bare = e.sourceHandle.replace(/-(in|out)$/, "");
        const rearId = inputToNew.get(bare);
        if (rearId) return { ...e, sourceHandle: `${rearId}-rear` };
        const frontId = outputToNew.get(bare);
        if (frontId) return { ...e, sourceHandle: `${frontId}-front` };
      }
      if (e.target === nodeId && e.targetHandle) {
        const bare = e.targetHandle.replace(/-(in|out)$/, "");
        const rearId = inputToNew.get(bare);
        if (rearId) return { ...e, targetHandle: `${rearId}-rear` };
        const frontId = outputToNew.get(bare);
        if (frontId) return { ...e, targetHandle: `${frontId}-front` };
      }
      return e;
    });

    set({ nodes: newNodes, edges: newEdges });
    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
  },

  syncDeviceFromTemplate: (nodeId) => {
    const state = get();
    const node = state.nodes.find((n) => n.id === nodeId && n.type === "device") as DeviceNode | undefined;
    if (!node?.data.templateId) return null;
    const template = getTemplateById(node.data.templateId, state.customTemplates);
    if (!template || template.version == null) return null;

    const result = syncDeviceWithTemplate(node.data, template, nodeId, state.edges);
    const oldPorts = node.data.ports;

    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) =>
        n.id === nodeId && n.type === "device"
          ? ({ ...n, data: result.updatedData } as DeviceNode)
          : n,
      ),
    });

    // Syncing keeps port IDs stable but can change a port's signal type under a live
    // cable, stranding it exactly like a hand edit — so stage the same conflicts
    // updateDevice and propagateTemplateToInstances do (#306). Without this the dialog
    // only appeared when the sync was redone, since redo revalidates (#326).
    const conflicts = findInvalidatedConnections(get().nodes, get().edges, nodeId, oldPorts);
    if (conflicts.length > 0) {
      const existing = get().pendingPortEditConflicts ?? [];
      const seen = new Set(existing.map((c) => c.edgeId));
      const fresh = conflicts.filter((c) => !seen.has(c.edgeId));
      if (fresh.length > 0) set({ pendingPortEditConflicts: [...existing, ...fresh] });
    }

    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
    return result;
  },

  propagateTemplateToInstances: (sourceTemplateId, newTemplate, excludeNodeId) => {
    const state = get();
    const targetIds = new Set(
      state.nodes
        .filter(
          (n) =>
            n.type === "device" &&
            (n.data as DeviceData).templateId === sourceTemplateId &&
            n.id !== excludeNodeId,
        )
        .map((n) => n.id),
    );
    if (targetIds.size === 0) return { updated: 0 };

    pushUndo({ nodes: state.nodes, edges: state.edges });

    // Reconcile each instance against the new definition. syncDeviceWithTemplate keeps
    // device-side port IDs stable (so live edges stay attached), adds new template ports,
    // preserves per-instance overrides, and only orphans removed ports — never touching the
    // edge list. Re-point templateId/version so a forked built-in now tracks the user copy.
    const oldPortsByNodeId = new Map<string, Port[]>();
    const newNodes = state.nodes.map((n) => {
      if (!targetIds.has(n.id) || n.type !== "device") return n;
      const dn = n as DeviceNode;
      oldPortsByNodeId.set(n.id, dn.data.ports);
      const { updatedData } = syncDeviceWithTemplate(dn.data, newTemplate, n.id, state.edges);
      return {
        ...dn,
        data: {
          ...updatedData,
          ...(newTemplate.id ? { templateId: newTemplate.id } : {}),
          ...(newTemplate.version != null ? { templateVersion: newTemplate.version } : {}),
        },
      } as DeviceNode;
    });

    set({ nodes: newNodes });

    // The propagated port changes can strand these instances' connections exactly like a
    // direct edit, so run the same revalidation over every updated instance and fold the
    // failures into the pending list — the editor's updateDevice may already have staged
    // the edited instance's conflicts, and one dialog should cover them all (#306).
    const propagated: PortEditConflict[] = [];
    for (const [id, oldPorts] of oldPortsByNodeId) {
      propagated.push(...findInvalidatedConnections(get().nodes, get().edges, id, oldPorts));
    }
    if (propagated.length > 0) {
      // A cable between two updated instances is found once from each end — dedupe
      // across the merged list so each edge stages a single conflict.
      const existing = get().pendingPortEditConflicts ?? [];
      const seen = new Set(existing.map((c) => c.edgeId));
      const fresh = propagated.filter((c) => {
        if (seen.has(c.edgeId)) return false;
        seen.add(c.edgeId);
        return true;
      });
      if (fresh.length > 0) set({ pendingPortEditConflicts: [...existing, ...fresh] });
    }

    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
    return { updated: targetIds.size };
  },

  swapDevice: (nodeId, plan) => {
    const state = get();
    const node = state.nodes.find((n) => n.id === nodeId && n.type === "device") as DeviceNode | undefined;
    if (!node) {
      set({ deviceSwapTarget: null });
      return;
    }

    pushUndo({ nodes: state.nodes, edges: state.edges });

    const oldData = node.data;
    const newTemplate = plan.newTemplate;
    const customTemplates = state.customTemplates;

    // 1. Build base ports — clone with fresh IDs and stamp templatePortId.
    const basePorts = clonePorts(newTemplate.ports);
    basePorts.forEach((p, i) => { p.templatePortId = newTemplate.ports[i].id; });
    const baseByTemplateId = new Map<string, Port>();
    newTemplate.ports.forEach((tp, i) => { baseByTemplateId.set(tp.id, basePorts[i]); });

    // 2. Build slots respecting plan.installedCards (only enabled cards installed).
    //    Walk slot defs depth-first; empty/unmatched slots get their template defaults.
    const installedSlots: InstalledSlot[] = [];
    const cardPorts: Port[] = [];
    const cardByRef = new Map<string, Map<string, Port>>(); // slotId → (cardTemplatePortId → clonedPort)

    // A user template's nested-slot overrides (`parent/child` ids) are applied where the walk
    // reaches that path, not walked as extra top-level slots (#422).
    const { topLevel: newTopSlots, overrides: newSlotOverrides } = splitSlotOverrides(newTemplate.slots);
    const walkSlotDefs = (slotDefs: SlotDefinition[], parentPath: string | undefined, parentLabel: string | undefined) => {
      for (const rawSd of slotDefs) {
        const fullId = parentPath ? `${parentPath}/${rawSd.id}` : rawSd.id;
        const sd = parentPath ? applySlotOverride(rawSd, fullId, newSlotOverrides) : rawSd;
        const fullLabel = parentLabel ? `${parentLabel} > ${sd.label}` : sd.label;
        const planned = plan.installedCards.find((c) => c.slotId === fullId && c.enabled);
        const cardTplId = planned ? planned.cardTemplateId : sd.defaultCardId;
        const cardTpl = cardTplId ? getTemplateById(cardTplId, customTemplates) : undefined;

        if (cardTpl) {
          const cloned = cloneCardPorts(cardTpl.ports, fullId, fullLabel);
          cloned.forEach((p, i) => { p.templatePortId = cardTpl.ports[i].id; });
          cardPorts.push(...cloned);
          const refMap = new Map<string, Port>();
          cardTpl.ports.forEach((cp, i) => refMap.set(cp.id, cloned[i]));
          cardByRef.set(fullId, refMap);

          installedSlots.push({
            slotId: fullId,
            label: sd.label,
            slotFamily: sd.slotFamily,
            ...(parentPath ? { parentSlotId: parentPath } : {}),
            ...(sd.hideWhenEmpty ? { hideWhenEmpty: true } : {}),
            cardTemplateId: cardTpl.id,
            cardLabel: cardTpl.label,
            cardManufacturer: cardTpl.manufacturer,
            cardModelNumber: cardTpl.modelNumber,
            cardUnitCost: cardTpl.unitCost,
            portIds: cloned.map((p) => p.id),
          });
          if (cardTpl.slots && cardTpl.slots.length > 0) {
            walkSlotDefs(cardTpl.slots, fullId, fullLabel);
          }
        } else {
          installedSlots.push({
            slotId: fullId,
            label: sd.label,
            slotFamily: sd.slotFamily,
            ...(parentPath ? { parentSlotId: parentPath } : {}),
            ...(sd.hideWhenEmpty ? { hideWhenEmpty: true } : {}),
            portIds: [],
          });
        }
      }
    };
    if (newTopSlots.length > 0) {
      walkSlotDefs(newTopSlots, undefined, undefined);
    }

    // Drop the new template's copies of ports its installed cards just brought (templates
    // saved by older builds kept them as chassis ports — #422); a ref to a dropped copy
    // follows to the card port that replaced it.
    const { kept: keptBasePorts, replacedBy: bakedReplacedBy } = dropBakedCardPorts(basePorts, cardPorts);
    const newPorts: Port[] = [...keptBasePorts, ...cardPorts];

    // 3. Resolve NewPortRef → final Port.
    const resolveRef = (ref: NewPortRef): Port | undefined => {
      if (ref.kind === "base") {
        const base = baseByTemplateId.get(ref.templatePortId);
        return base ? bakedReplacedBy.get(base.id) ?? base : undefined;
      }
      return cardByRef.get(ref.slotId)?.get(ref.cardTemplatePortId);
    };

    // 4. Per-port preservation: carry user customizations (label, flipped, network config,
    //    notes, etc.) from old port onto its remapped new port. mergePort-style.
    const mergedNewPortIds = new Set<string>();
    for (const m of plan.mappings) {
      if (!m.newPortRef) continue;
      const target = resolveRef(m.newPortRef);
      if (!target) continue;
      if (mergedNewPortIds.has(target.id)) continue;
      mergedNewPortIds.add(target.id);
      const op = m.oldPort;
      if (op.label) target.label = op.label;
      if (op.flipped) target.flipped = op.flipped;
      if (op.notes) target.notes = op.notes;
      if (op.activeConfig) target.activeConfig = { ...op.activeConfig };
      if (op.linkSpeed) target.linkSpeed = op.linkSpeed;
      if (op.gender) target.gender = op.gender;
      if (op.poeDrawW != null) target.poeDrawW = op.poeDrawW;
      if (op.networkConfig && NETWORK_SIGNAL_TYPES.has(target.signalType)) {
        target.networkConfig = { ...op.networkConfig };
      }
    }

    // 5. Build new DeviceData. Take factual fields from template; preserve a small set
    //    of instance-level customizations from the old device.
    const userRenamed = !isAutoNamedDevice(oldData);
    const preservedLabel = userRenamed ? oldData.label : newTemplate.label;
    // The device's own header color survives the swap — a swap changes the model, not the
    // color the user (or the default header color setting) gave this device. Only a device
    // that never had one picks up a color the new template carries, so swapping into a
    // template that was saved with a header color still colors the device (#354).
    // FACE: every device is stamped with the built-in red, so red alone is not a color of its
    // own — a template saved with a color still wins over it.
    const ownHeaderColor = oldData.headerColor === DEFAULT_HEADER_COLOR ? undefined : oldData.headerColor;
    const swappedHeaderColor = ownHeaderColor ?? normalizeHeaderColor(newTemplate.headerColor) ?? oldData.headerColor;
    const newData: DeviceData = {
      label: preservedLabel,
      deviceType: newTemplate.deviceType,
      ports: newPorts,
      ...(newTemplate.color ? { color: newTemplate.color } : {}),
      ...(userRenamed ? {} : { baseLabel: newTemplate.label }),
      model: newTemplate.label,
      ...(newTemplate.shortName ? { shortName: newTemplate.shortName } : {}),
      ...(newTemplate.id ? { templateId: newTemplate.id } : {}),
      ...(newTemplate.version ? { templateVersion: newTemplate.version } : {}),
      ...(newTemplate.manufacturer ? { manufacturer: newTemplate.manufacturer } : {}),
      ...(newTemplate.modelNumber ? { modelNumber: newTemplate.modelNumber } : {}),
      ...(newTemplate.referenceUrl ? { referenceUrl: newTemplate.referenceUrl } : {}),
      ...(newTemplate.installCable ? { installCable: newTemplate.installCable } : {}),
      ...(newTemplate.installNotes ? { installNotes: newTemplate.installNotes } : {}),
      ...(newTemplate.planSymbol ? { planSymbol: { ...newTemplate.planSymbol } } : {}),
      ...(newTemplate.speakerLoad ? { speakerLoad: { ...newTemplate.speakerLoad } } : {}),
      ...(newTemplate.ampLoad ? { ampLoad: { ...newTemplate.ampLoad } } : {}),
      ...(newTemplate.category ? { category: newTemplate.category } : {}),
      ...(newTemplate.powerDrawW != null ? { powerDrawW: newTemplate.powerDrawW } : {}),
      ...(newTemplate.powerCapacityW != null ? { powerCapacityW: newTemplate.powerCapacityW } : {}),
      ...(newTemplate.voltage ? { voltage: newTemplate.voltage } : {}),
      ...(newTemplate.poeBudgetW != null ? { poeBudgetW: newTemplate.poeBudgetW } : {}),
      ...(newTemplate.poeDrawW != null ? { poeDrawW: newTemplate.poeDrawW } : {}),
      ...(newTemplate.unitCost != null ? { unitCost: newTemplate.unitCost } : {}),
      ...(newTemplate.thermalBtuh != null ? { thermalBtuh: newTemplate.thermalBtuh } : {}),
      ...(newTemplate.searchTerms?.length ? { searchTerms: [...newTemplate.searchTerms] } : {}),
      ...(newTemplate.heightMm != null ? { heightMm: newTemplate.heightMm } : {}),
      ...(newTemplate.widthMm != null ? { widthMm: newTemplate.widthMm } : {}),
      ...(newTemplate.depthMm != null ? { depthMm: newTemplate.depthMm } : {}),
      ...(newTemplate.weightKg != null ? { weightKg: newTemplate.weightKg } : {}),
      ...(newTemplate.rackForm ? { rackForm: newTemplate.rackForm } : {}),
      ...(newTemplate.isVenueProvided ? { isVenueProvided: true } : {}),
      ...(newTemplate.deviceType === "cable-accessory" ? { isCableAccessory: true } : {}),
      ...(installedSlots.length > 0 ? { slots: installedSlots } : {}),
      ...(newTemplate.auxiliaryData?.length
        ? { auxiliaryData: newTemplate.auxiliaryData.map((r) => ({ ...r })) }
        : { auxiliaryData: [{ text: "{{deviceType}}", position: "header" as const }] }),
      // Preserved instance fields:
      ...(oldData.hostname ? { hostname: oldData.hostname } : (newTemplate.hostname ? { hostname: newTemplate.hostname } : {})),
      ...(oldData.useShortName !== undefined ? { useShortName: oldData.useShortName } : {}),
      ...(oldData.wrapLabel !== undefined ? { wrapLabel: oldData.wrapLabel } : {}),
      // Width mode belongs to the instance, not the model: a swap neither opts in nor out (#418).
      ...(oldData.fitWidth ? { fitWidth: true } : {}),
      ...(swappedHeaderColor ? { headerColor: swappedHeaderColor } : {}),
    };

    // 6. Remap edges. For each mapping with a target, compute the new handle. Otherwise drop.
    const droppedEdgeIds = new Set<string>();
    const linkedIdsToDrop = new Set<string>();
    const edgeHandleUpdates = new Map<string, { sourceHandle?: string; targetHandle?: string }>();
    let remappedCount = 0;

    const markDropped = (edges: ConnectionEdge[]) => {
      for (const e of edges) {
        droppedEdgeIds.add(e.id);
        if (e.data?.linkedConnectionId) linkedIdsToDrop.add(e.data.linkedConnectionId);
      }
    };

    for (const m of plan.mappings) {
      if (!m.newPortRef) {
        markDropped(m.edges);
        continue;
      }
      const target = resolveRef(m.newPortRef);
      if (!target) {
        markDropped(m.edges);
        continue;
      }
      const newSuffix = chooseNewHandleSuffix(m.oldHandleSuffix, target.direction);
      if (newSuffix === null) {
        markDropped(m.edges);
        continue;
      }
      const newHandle = target.id + newSuffix;
      for (const e of m.edges) {
        const upd = edgeHandleUpdates.get(e.id) ?? {};
        if (m.oldEndpoint === "source") upd.sourceHandle = newHandle;
        else upd.targetHandle = newHandle;
        edgeHandleUpdates.set(e.id, upd);
        remappedCount++;
      }
    }

    // 7. Cascade drops to stub-leg partners and stub-label nodes.
    if (linkedIdsToDrop.size > 0) {
      for (const e of state.edges) {
        if (e.data?.linkedConnectionId && linkedIdsToDrop.has(e.data.linkedConnectionId)) {
          droppedEdgeIds.add(e.id);
        }
      }
    }

    // 8. Assemble new edges + node array.
    const newEdges: ConnectionEdge[] = [];
    for (const e of state.edges) {
      if (droppedEdgeIds.has(e.id)) continue;
      const upd = edgeHandleUpdates.get(e.id);
      newEdges.push(upd ? { ...e, ...upd } : e);
    }

    let newNodes: SchematicNode[] = state.nodes.map((n) => {
      if (n.id !== nodeId) return n;
      return { ...n, data: newData } as DeviceNode;
    });
    if (linkedIdsToDrop.size > 0) {
      newNodes = newNodes.filter((n) => {
        if (n.type !== "stub-label") return true;
        const sd = n.data as import("./types").StubLabelData;
        return !linkedIdsToDrop.has(sd.linkedConnectionId);
      });
    }

    set({
      nodes: renumberNodes(newNodes),
      edges: newEdges,
      deviceSwapTarget: null,
    });

    const droppedCount = [...droppedEdgeIds].filter((id) => state.edges.some((e) => e.id === id)).length;
    const installedCount = plan.installedCards.filter((c) => c.enabled).length;
    let toast = remappedCount === 1
      ? t("Swapped to {label}: 1 connection remapped", { label: newTemplate.label })
      : t("Swapped to {label}: {n} connections remapped", { label: newTemplate.label, n: remappedCount });
    if (droppedCount > 0) toast += t(", {n} dropped", { n: droppedCount });
    if (installedCount > 0) {
      toast += installedCount === 1
        ? t("; 1 card installed")
        : t("; {n} cards installed", { n: installedCount });
    }
    get().addToast(toast, "success");
    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
  },

  swapCard: (nodeId, slotId, cardTemplateId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const nodeIdx = state.nodes.findIndex((n) => n.id === nodeId && n.type === "device");
    if (nodeIdx === -1) return;
    const node = state.nodes[nodeIdx] as DeviceNode;
    const data = node.data;
    const slots = data.slots ?? [];
    const slotIdx = slots.findIndex((s) => s.slotId === slotId);
    if (slotIdx === -1) return;

    const oldSlot = slots[slotIdx];

    // Collect ALL port IDs from this slot and any descendant slots. Match on whole
    // path segments (slotId itself, or slotId + "/..."), not a raw prefix — otherwise
    // a sibling whose id merely starts with this one (e.g. "slot1" vs "slot10", or
    // nested "slot-1/sub" vs "slot-1/sub2") would be wrongly swept in and its card/
    // ports/edges dropped.
    const descendantSlots = slots.filter(
      (s) => s.parentSlotId && (s.parentSlotId === slotId || s.parentSlotId.startsWith(`${slotId}/`)),
    );
    const allOldPortIds = new Set([
      ...oldSlot.portIds,
      ...descendantSlots.flatMap((s) => s.portIds),
    ]);
    const descendantSlotIds = new Set(descendantSlots.map((s) => s.slotId));

    // Remove old card's ports (including descendant ports)
    let newPorts = data.ports.filter((p) => !allOldPortIds.has(p.id));

    // Remove edges connected to old card's ports
    const newEdges = allOldPortIds.size > 0
      ? state.edges.filter((e) => {
          const srcHandle = e.sourceHandle ?? "";
          const tgtHandle = e.targetHandle ?? "";
          if (e.source === nodeId && allOldPortIds.has(srcHandle)) return false;
          if (e.target === nodeId && allOldPortIds.has(tgtHandle)) return false;
          if (e.source === nodeId && allOldPortIds.has(srcHandle.replace(/-(in|out|rear|front)$/, ""))) return false;
          if (e.target === nodeId && allOldPortIds.has(tgtHandle.replace(/-(in|out|rear|front)$/, ""))) return false;
          return true;
        })
      : state.edges;

    // Remove descendant slots from the array
    let newSlots = slots.filter((s) => !descendantSlotIds.has(s.slotId));

    // Build new slot (with recursive sub-slot processing)
    let newSlot: InstalledSlot;
    let childSlots: InstalledSlot[] = [];
    if (cardTemplateId) {
      const cardTpl = getTemplateById(cardTemplateId, state.customTemplates);
      if (!cardTpl) return;

      // Determine display label for port sections
      const parentLabel = oldSlot.parentSlotId
        ? slots.find((s) => s.slotId === oldSlot.parentSlotId)?.label
        : undefined;
      const displayLabel = parentLabel ? `${parentLabel} > ${oldSlot.label}` : oldSlot.label;

      const cardPorts = cloneCardPorts(cardTpl.ports, slotId, displayLabel);
      newPorts = [...newPorts, ...cardPorts];
      newSlot = {
        slotId,
        label: oldSlot.label,
        slotFamily: oldSlot.slotFamily,
        ...(oldSlot.parentSlotId ? { parentSlotId: oldSlot.parentSlotId } : {}),
        ...(oldSlot.hideWhenEmpty ? { hideWhenEmpty: true } : {}),
        cardTemplateId: cardTpl.id,
        cardLabel: cardTpl.label,
        cardManufacturer: cardTpl.manufacturer,
        cardModelNumber: cardTpl.modelNumber,
        cardUnitCost: cardTpl.unitCost,
        portIds: cardPorts.map((p) => p.id),
      };

      // Process new card's sub-slots recursively
      if (cardTpl.slots && cardTpl.slots.length > 0) {
        const nested = processTemplateSlots(cardTpl.slots, state.customTemplates, slotId, displayLabel);
        childSlots = nested.installedSlots;
        newPorts = [...newPorts, ...nested.ports];
      }
    } else {
      newSlot = {
        slotId,
        label: oldSlot.label,
        slotFamily: oldSlot.slotFamily,
        ...(oldSlot.parentSlotId ? { parentSlotId: oldSlot.parentSlotId } : {}),
        ...(oldSlot.hideWhenEmpty ? { hideWhenEmpty: true } : {}),
        portIds: [],
      };
    }

    newSlots = newSlots.map((s) => (s.slotId === slotId ? newSlot : s));
    // Insert child slots right after the parent slot
    if (childSlots.length > 0) {
      const parentIdx = newSlots.findIndex((s) => s.slotId === slotId);
      newSlots.splice(parentIdx + 1, 0, ...childSlots);
    }

    const newNode = {
      ...node,
      data: { ...data, ports: newPorts, slots: newSlots },
    } as DeviceNode;

    const newNodes = state.nodes.map((n, i) => (i === nodeIdx ? newNode : n));
    set({ nodes: newNodes, edges: newEdges });
    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
  },

  addSlot: (nodeId, { label, slotFamily }) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const nodeIdx = state.nodes.findIndex((n) => n.id === nodeId && n.type === "device");
    if (nodeIdx === -1) return;
    const node = state.nodes[nodeIdx] as DeviceNode;
    const data = node.data;
    const slots = data.slots ?? [];

    const newSlot: InstalledSlot = {
      slotId: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      slotFamily,
      portIds: [],
    };

    const newNode = {
      ...node,
      data: { ...data, slots: [...slots, newSlot] },
    } as DeviceNode;

    set({ nodes: state.nodes.map((n, i) => (i === nodeIdx ? newNode : n)) });
    get().saveToLocalStorage();
  },

  addSlots: (nodeId, slots) => {
    if (slots.length === 0) return;
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const nodeIdx = state.nodes.findIndex((n) => n.id === nodeId && n.type === "device");
    if (nodeIdx === -1) return;
    const node = state.nodes[nodeIdx] as DeviceNode;
    const data = node.data;
    const existing = data.slots ?? [];

    const stamp = Date.now();
    const newSlots: InstalledSlot[] = slots.map((s, i) => ({
      slotId: `slot-${stamp}-${Math.random().toString(36).slice(2, 6)}-${i}`,
      label: s.label,
      slotFamily: s.slotFamily,
      portIds: [],
    }));

    const newNode = {
      ...node,
      data: { ...data, slots: [...existing, ...newSlots] },
    } as DeviceNode;

    set({ nodes: state.nodes.map((n, i) => (i === nodeIdx ? newNode : n)) });
    get().saveToLocalStorage();
  },

  updateSlot: (nodeId, slotId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const nodeIdx = state.nodes.findIndex((n) => n.id === nodeId && n.type === "device");
    if (nodeIdx === -1) return;
    const node = state.nodes[nodeIdx] as DeviceNode;
    const data = node.data;
    const slots = data.slots ?? [];
    if (!slots.some((s) => s.slotId === slotId)) return;

    const newSlots = slots.map((s) =>
      s.slotId === slotId
        ? {
            ...s,
            ...(patch.label !== undefined ? { label: patch.label } : {}),
            ...(patch.slotFamily !== undefined ? { slotFamily: patch.slotFamily } : {}),
            ...(patch.hidden !== undefined ? { hidden: patch.hidden } : {}),
          }
        : s,
    );

    const newNode = { ...node, data: { ...data, slots: newSlots } } as DeviceNode;
    set({ nodes: state.nodes.map((n, i) => (i === nodeIdx ? newNode : n)) });
    get().saveToLocalStorage();
  },

  removeSlot: (nodeId, slotId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const nodeIdx = state.nodes.findIndex((n) => n.id === nodeId && n.type === "device");
    if (nodeIdx === -1) return;
    const node = state.nodes[nodeIdx] as DeviceNode;
    const data = node.data;
    const slots = data.slots ?? [];
    const target = slots.find((s) => s.slotId === slotId);
    if (!target) return;

    // Slot and all descendants (nested cards). Match whole path segments, not a raw
    // prefix, so a sibling whose id merely starts with this one (e.g. "slot1" vs
    // "slot10") isn't swept in. (Mirrors the descendant match in swapCard.)
    const descendants = slots.filter(
      (s) => s.parentSlotId && (s.parentSlotId === slotId || s.parentSlotId.startsWith(`${slotId}/`)),
    );
    const removedSlotIds = new Set<string>([slotId, ...descendants.map((s) => s.slotId)]);
    const removedPortIds = new Set<string>([
      ...target.portIds,
      ...descendants.flatMap((s) => s.portIds),
    ]);

    const newPorts = data.ports.filter((p) => !removedPortIds.has(p.id));
    const newSlots = slots.filter((s) => !removedSlotIds.has(s.slotId));

    const newEdges = removedPortIds.size > 0
      ? state.edges.filter((e) => {
          const srcHandle = e.sourceHandle ?? "";
          const tgtHandle = e.targetHandle ?? "";
          if (e.source === nodeId && removedPortIds.has(srcHandle)) return false;
          if (e.target === nodeId && removedPortIds.has(tgtHandle)) return false;
          if (e.source === nodeId && removedPortIds.has(srcHandle.replace(/-(in|out|rear|front)$/, ""))) return false;
          if (e.target === nodeId && removedPortIds.has(tgtHandle.replace(/-(in|out|rear|front)$/, ""))) return false;
          return true;
        })
      : state.edges;

    const newNode = {
      ...node,
      data: { ...data, ports: newPorts, slots: newSlots },
    } as DeviceNode;

    set({ nodes: state.nodes.map((n, i) => (i === nodeIdx ? newNode : n)), edges: newEdges });
    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
  },

  restoreDeviceSlotState: (nodeId, snapshot) => {
    const state = get();
    const nodeIdx = state.nodes.findIndex((n) => n.id === nodeId && n.type === "device");
    if (nodeIdx === -1) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const node = state.nodes[nodeIdx] as DeviceNode;

    // Only this device's connections are swapped. Ones that survive keep their place in
    // the list; ones the snapshot brings back (e.g. undoing a slot removal) are appended.
    const snapIds = new Set(snapshot.edges.map((e) => e.id));
    const currentIds = new Set(state.edges.map((e) => e.id));
    const touches = (e: ConnectionEdge) => e.source === nodeId || e.target === nodeId;
    const newEdges = [
      ...state.edges.filter((e) => !touches(e) || snapIds.has(e.id)),
      ...snapshot.edges.filter((e) => !currentIds.has(e.id)),
    ];

    const { slots: _drop, ...rest } = node.data;
    const newNode = {
      ...node,
      data: { ...rest, ports: snapshot.ports, ...(snapshot.slots ? { slots: snapshot.slots } : {}) },
    } as DeviceNode;
    set({ nodes: state.nodes.map((n, i) => (i === nodeIdx ? newNode : n)), edges: newEdges });
    settleFitWidthChanges(state.nodes); // #418: right-side tags/waypoints follow a width change
    get().saveToLocalStorage();
  },

  setEditingNodeId: (id) => {
    set({ editingNodeId: id });
  },

  setCreatingNodeId: (id) => {
    if (!id) provisionalUndoMark = null; // committed (or discarded) — no longer provisional
    set({ creatingNodeId: id });
  },

  createAndEditDevice: (template, position) => {
    const topBefore = undoStack[undoStack.length - 1];
    get().addDevice(template, position);
    const nodes = get().nodes;
    const newNodeId = nodes[nodes.length - 1].id;
    const topAfter = undoStack[undoStack.length - 1];
    provisionalUndoMark = topAfter && topAfter !== topBefore ? { nodeId: newNodeId, entry: topAfter } : null;
    set({ editingNodeId: newNodeId, creatingNodeId: newNodeId });
  },

  discardProvisionalDevice: (nodeId) => {
    // Only the device still awaiting its first Apply — never one already committed.
    if (get().creatingNodeId !== nodeId) return;
    const mark = provisionalUndoMark?.nodeId === nodeId ? provisionalUndoMark.entry : null;
    provisionalUndoMark = null;
    const idx = mark ? undoStack.lastIndexOf(mark) : -1;
    if (idx >= 0) {
      // Drop every step pushed since the device was placed, then undo the placement
      // itself — the schematic is back exactly as it was (labels renumbered by the
      // placement included) and none of those steps linger in canvas history.
      undoStack.length = idx + 1;
      get().undo();
      redoStack.length = 0;
      set({ creatingNodeId: null, undoSize: undoStack.length, redoSize: 0 });
      return;
    }
    // The placement step has aged out of the history cap: remove the device directly.
    const state = get();
    if (!state.nodes.some((n) => n.id === nodeId)) {
      set({ creatingNodeId: null });
      return;
    }
    set({
      nodes: renumberNodes(state.nodes.filter((n) => n.id !== nodeId)),
      edges: state.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      creatingNodeId: null,
    });
    get().saveToLocalStorage();
  },

  addRoom: (label, position, size) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const newRoom: SchematicNode = {
      id: nextRoomId(),
      type: "room",
      position,
      data: { label },
      style: { width: size?.width ?? 400, height: size?.height ?? 300 },
      selected: true,
      zIndex: -1,
    };
    // Rooms must appear before their potential children in the array
    // Deselect everything else so the new room is the sole selection
    const deselected = state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n));
    set({ nodes: applyRoomStacking([newRoom, ...deselected]) });
    // Capture any existing devices that now fall inside the new room's bounds
    get().reparentAllDevices({ skipUndo: true });
    get().saveToLocalStorage();
  },

  raumKaestenAusPlan: (pageId) => {
    const page = get().pages.find((p) => p.id === pageId) as FloorplanPage | undefined;
    const out = { kaesten: 0, geraete: 0 };
    if (!page || page.type !== "floorplan" || !page.rooms?.length) return out;
    const labelOf = (n: SchematicNode | undefined) => (n?.data as { label?: string } | undefined)?.label;
    // Which devices go where: by the plan room their symbol stands in.
    const jeRaum = new Map<string, string[]>();
    const gesehen = new Set<string>();
    for (const s of page.symbols ?? []) {
      if (!s.deviceNodeId || gesehen.has(s.deviceNodeId)) continue;
      const node = get().nodes.find((n) => n.id === s.deviceNodeId);
      const raum = raumAn(page, s.positionMm);
      if (!node || node.type !== "device" || !raum) continue;
      const titel = raumTitel(raum);
      const eltern = node.parentId ? get().nodes.find((n) => n.id === node.parentId) : undefined;
      // Filed somewhere by hand — a rack, a box of the user's own — stays there.
      if (eltern && labelOf(eltern) !== page.label) continue;
      gesehen.add(s.deviceNodeId);
      jeRaum.set(titel, [...(jeRaum.get(titel) ?? []), s.deviceNodeId]);
    }
    if (jeRaum.size === 0) return out;
    const COLS = 3, COL_W = 170, ROW_H = 120;
    runAsSingleUndoStep(["raumkaesten"], () => {
      const frei = get().nodes.filter((n) => !n.parentId);
      const unten = frei.reduce((y, n) => Math.max(y, n.position.y + (Number(n.style?.height) || 200)), 0) + 120;
      let x = frei.reduce((m, n) => Math.min(m, n.position.x), 0);
      for (const [titel, ids] of jeRaum) {
        const finde = () => get().nodes.find((n) => n.type === "room" && labelOf(n) === titel);
        let kasten = finde();
        const schon = kasten ? get().nodes.filter((n) => n.parentId === kasten!.id).length : 0;
        const zeilen = Math.ceil((schon + ids.length) / COLS);
        const breite = 40 + Math.min(COLS, schon + ids.length) * COL_W, hoehe = 60 + zeilen * ROW_H;
        if (!kasten) {
          get().addRoom(titel, { x, y: unten }, { width: breite, height: hoehe });
          x += breite + 60;
          out.kaesten += 1;
          kasten = finde();
        } else if ((Number(kasten.style?.width) || 0) < breite || (Number(kasten.style?.height) || 0) < hoehe) {
          get().resizeRoom(kasten.id, { width: Math.max(Number(kasten.style?.width) || 0, breite), height: Math.max(Number(kasten.style?.height) || 0, hoehe) }, { skipUndo: true });
        }
        if (!kasten) continue;
        ids.forEach((id, i) => {
          const k = schon + i;
          if (get().placeDeviceInRoom(id, kasten!.id, { x: 20 + (k % COLS) * COL_W, y: 40 + Math.floor(k / COLS) * ROW_H })) out.geraete += 1;
        });
      }
    });
    return out;
  },

  addDeviceForFloorplan: (template, roomLabel) => {
    const roomOf = () => get().nodes.find((n) => n.type === "room" && (n.data as { label?: string }).label === roomLabel);

    // One room collects everything placed from a plan, so the schematic shows where these
    // devices came from instead of scattering them over the canvas.
    if (!roomOf()) {
      const others = get().nodes.filter((n) => !n.parentId);
      const bottom = others.reduce((y, n) => Math.max(y, n.position.y + (Number(n.style?.height) || 200)), 0);
      const left = others.reduce((x, n) => Math.min(x, n.position.x), 0);
      get().addRoom(roomLabel, { x: left, y: bottom + 120 }, { width: 560, height: 380 });
    }
    const room = roomOf();
    if (!room) return undefined;

    // Tile inside the room so several drops do not land on top of each other.
    const inRoom = get().nodes.filter((n) => n.parentId === room.id).length;
    const COLS = 3, COL_W = 170, ROW_H = 120;
    const position = {
      x: room.position.x + 20 + (inRoom % COLS) * COL_W,
      y: room.position.y + 40 + Math.floor(inRoom / COLS) * ROW_H,
    };

    const before = new Set(get().nodes.map((n) => n.id));
    get().addDevice(template, position);
    const created = get().nodes.find((n) => n.type === "device" && !before.has(n.id));
    if (!created) return undefined;
    // addDevice places in canvas coordinates; reparenting files it under the room.
    get().reparentNode(created.id, position, { skipUndo: true });
    get().saveToLocalStorage();
    return created.id;
  },

  addDeviceForPlanSymbol: (pageId, symbolId, position) => {
    const page = get().pages.find((p): p is FloorplanPage => p.id === pageId && p.type === "floorplan");
    const symbol = page?.symbols.find((sym) => sym.id === symbolId);
    const group = page?.groups.find((g) => g.id === symbol?.groupId);
    // Without a model behind the group there is nothing to create — the library offers
    // only symbols whose group is bound to one.
    const template = group?.templateId ? getTemplateById(group.templateId, get().customTemplates) : undefined;
    if (!page || !symbol || !template) return undefined;

    let createdId: string | undefined;
    // Creating the device and linking the symbol is one action to the planner, so it is
    // one step to undo.
    get().runAsSingleUndoStep(() => {
      const before = new Set(get().nodes.map((n) => n.id));
      get().addDevice(template, position);
      const created = get().nodes.find((n) => n.type === "device" && !before.has(n.id));
      if (!created) return;
      createdId = created.id;
      get().updateFloorplanSymbol(pageId, symbolId, { deviceNodeId: created.id });
    });
    return createdId;
  },

  updateRoomLabel: (nodeId, label) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) => {
        if (n.id !== nodeId) return n;
        return { ...n, data: { ...n.data, label } } as SchematicNode;
      }),
    });
    get().saveToLocalStorage();
  },

  updateRoom: (nodeId, data) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const existingRoom = state.nodes.find((n) => n.id === nodeId && n.type === "room");
    const existingData = existingRoom?.data as import("./types").RoomData | undefined;
    const prevLinkedRackPageId = existingData?.linkedRackPageId;
    const prevLinkedRackId = existingData?.linkedRackId;
    const newLinkedRackPageId = data.linkedRackPageId;
    const newLinkedRackId = data.linkedRackId;
    const linkChanged = newLinkedRackPageId !== prevLinkedRackPageId || newLinkedRackId !== prevLinkedRackId;

    const updatedNodes = state.nodes.map((n) => {
      if (n.id !== nodeId || n.type !== "room") return n;
      const wasLocked = (n.data as import("./types").RoomData).locked;
      const merged = wasLocked ? { ...data, locked: true } : data;
      return { ...n, data: merged } as SchematicNode;
    });

    // Update rack backpointers atomically when link changes
    let updatedPages = state.pages;
    if (linkChanged) {
      updatedPages = state.pages.map((p): SchematicPage => {
        if (p.type !== "rack-elevation") return p;
        // Set new rack's linkedRoomId
        if (newLinkedRackPageId && newLinkedRackId && p.id === newLinkedRackPageId) {
          return { ...p, racks: p.racks.map((r) => {
            // Clear any previous link this rack had to a different room
            if (r.id === newLinkedRackId) return { ...r, linkedRoomId: nodeId };
            // Clear other racks on this page if they were linked to the same room
            if (r.linkedRoomId === nodeId) return { ...r, linkedRoomId: undefined };
            return r;
          })};
        }
        // Clear old rack's linkedRoomId
        if (prevLinkedRackPageId && prevLinkedRackId && p.id === prevLinkedRackPageId) {
          return { ...p, racks: p.racks.map((r) => r.id === prevLinkedRackId ? { ...r, linkedRoomId: undefined } : r) };
        }
        return p;
      });
    }

    set({ nodes: updatedNodes, pages: updatedPages });
    get().saveToLocalStorage();
  },

  updateAnnotation: (nodeId, data) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== "annotation") return n;
        return { ...n, data: { ...n.data, ...data } } as SchematicNode;
      }),
    });
    get().saveToLocalStorage();
  },

  restackRoom: (nodeId, move) => {
    const state = get();
    const restacked = restackRoomOrder(state.nodes, nodeId, move);
    if (!restacked) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ nodes: applyRoomStacking(restacked) });
    get().saveToLocalStorage();
  },

  toggleRoomLock: (nodeId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== "room") return n;
        const wasLocked = (n.data as import("./types").RoomData).locked;
        const locked = !wasLocked;
        return {
          ...n,
          draggable: locked ? false : undefined,
          selectable: !locked,
          className: locked ? "locked" : undefined,
          data: {
            ...n.data,
            locked: locked || undefined, // keep JSON clean
          },
        } as SchematicNode;
      }),
    });
    get().saveToLocalStorage();
  },

  toggleEquipmentRack: (nodeId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== "room") return n;
        const wasRack = (n.data as import("./types").RoomData).isEquipmentRack;
        return {
          ...n,
          data: {
            ...n.data,
            isEquipmentRack: wasRack ? undefined : true,
          },
        } as SchematicNode;
      }),
    });
    get().saveToLocalStorage();
  },

  addNote: (position) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const newNote: SchematicNode = {
      id: nextNoteId(),
      type: "note",
      position,
      data: { html: "" },
      style: { width: 200, height: 100 },
    };
    set({ nodes: [...state.nodes, newNote] });
    get().saveToLocalStorage();
  },

  updateNoteHtml: (nodeId, html) => {
    set({
      nodes: get().nodes.map((n) =>
        n.id === nodeId && n.type === "note"
          ? { ...n, data: { ...n.data, html } } as SchematicNode
          : n,
      ),
    });
    get().saveToLocalStorage();
  },

  reparentNode: (nodeId, absolutePosition, options) => {
    const state = get();
    const node = state.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    const isRoom = node.type === "room";
    const center = nodeCenterFromAbsolute(node, absolutePosition);

    const targetRoom = findBestEnclosingRoom(nodeId, isRoom, center.x, center.y, state.nodes, nodeMap);

    const currentParent = node.parentId;
    const newParent = targetRoom?.id;

    if (currentParent === newParent) return; // no change

    if (!options?.skipUndo) {
      pushUndo({ nodes: state.nodes, edges: state.edges });
    }

    let updated = state.nodes.map((n) => {
      if (n.id !== nodeId) return n;
      if (newParent && targetRoom) {
        const targetAbsPos = getAbsolutePosition(targetRoom.id, nodeMap);
        return {
          ...n,
          parentId: newParent,
          position: {
            x: absolutePosition.x - targetAbsPos.x,
            y: absolutePosition.y - targetAbsPos.y,
          },
        };
      } else {
        return {
          ...n,
          parentId: undefined,
          position: absolutePosition,
        };
      }
    });

    updated = sortNodesParentFirst(updated);

    set({ nodes: updated });
    get().saveToLocalStorage();
  },

  placeDeviceInRoom: (nodeId, roomId, relativePosition) => {
    const state = get();
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    const room = nodeMap.get(roomId);
    const device = nodeMap.get(nodeId);
    // Unknown room/device, or the target isn't a room -> no-op. Return false so the
    // caller never mistakes a non-placement for success (the read-back alone can't tell
    // a rejected placement of an already-in-this-room device from a real one).
    if (!room || room.type !== "room" || !device) return false;

    const roomAbs = getAbsolutePosition(roomId, nodeMap);
    const rel = relativePosition ?? { x: 16, y: 16 };
    const absPos = { x: roomAbs.x + rel.x, y: roomAbs.y + rel.y };

    // PRE-CHECK (atomicity): will the device's center land in THIS room? Use the same
    // center math + enclosing-room logic reparentNode will use, so a success here
    // guarantees the commit below reparents into roomId. If the target room would not
    // win (the point is outside it, or inside a smaller nested room), change NOTHING —
    // no undo snapshot, no set, no save — and return false so a rejected placement has
    // no side effects and is never reported as success.
    const center = nodeCenterFromAbsolute(device, absPos);
    const winner = findBestEnclosingRoom(nodeId, false, center.x, center.y, state.nodes, nodeMap);
    if (winner?.id !== roomId) return false;

    // Idempotent: already in this room at exactly this position -> the desired end state
    // already holds, so report success without mutating or pushing an empty undo step.
    if (device.parentId === roomId && device.position.x === rel.x && device.position.y === rel.y) {
      return true;
    }

    // COMMIT: re-anchor the device's tags (as a drag/move would), move the device
    // to the absolute target as a temporarily top-level node, then let reparentNode do
    // the geometric reparent + relative-coord conversion + parent-first sort. Clearing
    // parentId first avoids reparentNode's "parent unchanged" early-return.
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const settled = settleTagsAfterMove(state.nodes, state.edges, new Set([nodeId])) ?? state.nodes;
    set({
      nodes: settled.map((n) =>
        n.id === nodeId ? { ...n, parentId: undefined, position: absPos } : n,
      ),
    });
    get().reparentNode(nodeId, absPos, { skipUndo: true });
    get().saveToLocalStorage();
    return true;
  },

  setNodePositions: (positions, options) => {
    const state = get();
    const ids = new Set(Object.keys(positions).filter((id) => state.nodes.some((n) => n.id === id)));
    if (!ids.size) return;
    if (!options?.skipUndo) pushUndo({ nodes: state.nodes, edges: state.edges });
    const moved = state.nodes.map((n) => (ids.has(n.id) ? { ...n, position: positions[n.id] } : n));
    set({ nodes: settleTagsAfterMove(moved, state.edges, ids) ?? moved });
    get().saveToLocalStorage();
  },

  setConnectionHandles: (changes) => {
    const state = get();
    const byId = new Map(changes.map((c) => [c.id, c] as const));
    if (!state.edges.some((e) => byId.has(e.id))) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const updatedEdges = state.edges.map((e) => {
      const c = byId.get(e.id);
      if (!c) return e;
      let data = e.data;
      if (data?.autoRouteWaypoints) {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { manualWaypoints, autoRouteWaypoints, ...rest } = data;
        data = rest as typeof data;
      }
      return { ...e, sourceHandle: c.sourceHandle, targetHandle: c.targetHandle, data };
    }) as typeof state.edges;
    set({ edges: updatedEdges, nodes: reconcileWaypointNodes(state.nodes, updatedEdges) });
    get().saveToLocalStorage();
  },

  clearEdgeWaypoints: (edgeIds) => {
    const state = get();
    const ids = new Set(edgeIds);
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const updatedEdges = state.edges.map((e) => {
      if (!ids.has(e.id) || !e.data?.manualWaypoints) return e;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { manualWaypoints, autoRouteWaypoints, ...restData } = e.data;
      return { ...e, data: restData };
    }) as typeof state.edges;
    set({ edges: updatedEdges, nodes: reconcileWaypointNodes(state.nodes, updatedEdges) });
    get().saveToLocalStorage();
  },

  resizeRoom: (nodeId, size, options) => {
    const state = get();
    const room = state.nodes.find((n) => n.id === nodeId && n.type === "room");
    if (!room) return;
    if (!options?.skipUndo) pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              style: { ...n.style, width: size.width, height: size.height },
              ...(n.measured ? { measured: { width: size.width, height: size.height } } : {}),
              ...(n.width !== undefined ? { width: size.width, height: size.height } : {}),
            }
          : n,
      ),
    });
    get().saveToLocalStorage();
  },

  reparentAllDevices: (options) => {
    const state = get();
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    const updates = new Map<string, { parentId: string | undefined; position: { x: number; y: number } }>();

    // Diagnostic fingerprint — should never fire on current code paths. If it
    // does, some mutation is parenting waypoints under rooms despite the skip
    // here and the migration. Surfaces in user consoles too so support can ask
    // "do you see [waypoint-orphan] anywhere?" for a 5-second triage.
    const orphaned = state.nodes.filter((n) => n.type === "waypoint" && n.parentId);
    if (orphaned.length > 0) {
      console.warn(
        "[waypoint-orphan]",
        orphaned.length,
        "waypoints carrying parentId at reparent time",
        orphaned.slice(0, 5).map((n) => ({
          id: n.id,
          parentId: n.parentId,
          edgeId: (n.data as { edgeId?: string } | undefined)?.edgeId,
        })),
      );
    }

    for (const node of state.nodes) {
      // Waypoints belong to edges, not rooms — reparenting them turns their
      // .position into relative-to-room coords, which downstream sync code
      // mistakes for absolute and corrupts manualWaypoints.
      if (node.type === "room" || node.type === "waypoint") continue;

      const absPos = getAbsolutePosition(node.id, nodeMap);
      const nodeW = node.measured?.width ?? 144;
      const nodeH = node.measured?.height ?? 48;
      const centerX = absPos.x + nodeW / 2;
      const centerY = absPos.y + nodeH / 2;

      const targetRoom = findBestEnclosingRoom(node.id, false, centerX, centerY, state.nodes, nodeMap);
      const newParent = targetRoom?.id;
      if (node.parentId === newParent) continue;

      if (targetRoom) {
        const targetAbs = getAbsolutePosition(targetRoom.id, nodeMap);
        updates.set(node.id, {
          parentId: targetRoom.id,
          position: { x: absPos.x - targetAbs.x, y: absPos.y - targetAbs.y },
        });
      } else {
        updates.set(node.id, { parentId: undefined, position: absPos });
      }
    }

    if (updates.size === 0) return;

    if (!options?.skipUndo) {
      pushUndo({ nodes: state.nodes, edges: state.edges });
    }

    let updated = state.nodes.map((n) => {
      const u = updates.get(n.id);
      if (!u) return n;
      return { ...n, parentId: u.parentId, position: u.position };
    });
    updated = sortNodesParentFirst(updated);
    set({ nodes: updated });
    get().saveToLocalStorage();
  },

  onRoomResizeEnd: (nodeId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    // Capture the descendant set BEFORE reconciling membership: a shrink can push
    // a child's center outside the new bounds, and reparentAllDevices then detaches
    // it (or hands it to another room) at its origin-shifted, off-grid absolute
    // position — the snap below must still cover those escapees.
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    const wasUnderRoom = new Set<string>();
    for (const n of state.nodes) {
      if (isAncestorOf(nodeId, n.id, nodeMap)) wasUnderRoom.add(n.id);
    }
    get().reparentAllDevices({ skipUndo: true });
    // A left/top-edge resize moves the room origin by arbitrary px — children
    // travel with it, so pull them back onto the absolute grid.
    get().snapRoomChildrenToGrid(nodeId, wasUnderRoom);
  },

  snapRoomChildrenToGrid: (roomId, extraIds) => {
    const state = get();
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    // state.nodes is kept parent-first (sortNodesParentFirst), so reading parent
    // offsets from newPos-then-nodeMap sums final positions for nested parents
    // (rack-in-room) too.
    const newPos = new Map<string, { x: number; y: number }>();
    for (const n of state.nodes) {
      // Same exclusions as snapNodesToGrid — stubs sit at sub-grid, port-centred Y.
      if (n.type === "stub-label" || n.type === "text-stub") continue;
      if (!isAncestorOf(roomId, n.id, nodeMap) && !extraIds?.has(n.id)) continue;
      const { dx, dy } = parentOffsetFromMap(n, nodeMap, newPos);
      const x = Math.round((n.position.x + dx) / GRID_SIZE) * GRID_SIZE - dx;
      const y = Math.round((n.position.y + dy) / GRID_SIZE) * GRID_SIZE - dy;
      if (x !== n.position.x || y !== n.position.y) newPos.set(n.id, { x, y });
    }
    if (newPos.size === 0) return;

    // Carry each tag along with the device it hangs off (#334). The correction above
    // is up to half a grid cell, and a tag left behind by it sits that far off its
    // port row for good: this writes nodes directly, so the reanchor pass never runs,
    // and healStubPortAlignment's band stops strictly short of half a cell. Moving the
    // pair rigidly means the gap is never opened — on a group drag, on a plain room
    // drag, and on a left/top-edge resize alike.
    const absShiftOf = (id: string): { dx: number; dy: number } | undefined => {
      const n = nodeMap.get(id);
      if (!n) return undefined;
      const moved = newPos.get(id) ?? n.position;
      const pre = parentOffsetFromMap(n, nodeMap);
      const post = parentOffsetFromMap(n, nodeMap, newPos);
      return {
        dx: moved.x + post.dx - (n.position.x + pre.dx),
        dy: moved.y + post.dy - (n.position.y + pre.dy),
      };
    };
    for (const n of state.nodes) {
      if (n.type !== "stub-label" && n.type !== "text-stub") continue;
      const hostId = tagHostId(n, state.nodes, state.edges, state.hiddenAdapterNodeIds);
      const host = hostId === undefined ? undefined : absShiftOf(hostId);
      if (!host) continue;
      // A tag inside the room already travels with its own parent; only the
      // remainder of its device's shift is still owed.
      const own = n.parentId ? absShiftOf(n.parentId) : undefined;
      const dx = host.dx - (own?.dx ?? 0);
      const dy = host.dy - (own?.dy ?? 0);
      if (dx === 0 && dy === 0) continue;
      newPos.set(n.id, { x: n.position.x + dx, y: n.position.y + dy });
    }
    set({
      nodes: state.nodes.map((n) => {
        const p = newPos.get(n.id);
        return p ? { ...n, position: p } : n;
      }),
    });
    get().saveToLocalStorage();
  },

  pushSnapshot: () => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
  },

  setPendingUndoSnapshot: () => {
    const state = get();
    pendingUndoSnapshot = structuredClone({ nodes: state.nodes, edges: state.edges, pages: state.pages, bundles: state.bundles, netzwerk: state.netzwerk });
  },

  clearPendingUndoSnapshot: () => {
    pendingUndoSnapshot = null;
  },

  flushPendingSnapshot: () => {
    if (pendingUndoSnapshot) {
      // pushUndo consumes pendingUndoSnapshot automatically
      pushUndo({ nodes: get().nodes, edges: get().edges });
    }
  },

  runAsSingleUndoStep: (fn) => {
    // One batch of one: the module-level runAsSingleUndoStep suppresses every push inside
    // fn, records the pre-batch snapshot once and saves once — only if something changed.
    runAsSingleUndoStep(["batch"], () => fn());
  },

  clearUndoHistory: () => {
    undoStack.length = 0;
    redoStack.length = 0;
    set({ undoSize: 0, redoSize: 0 });
  },

  undo: () => {
    const prev = undoStack.pop();
    if (!prev) return;
    const state = get();
    redoStack.push(structuredClone({ nodes: state.nodes, edges: state.edges, pages: state.pages, bundles: state.bundles, autoRoute: state.autoRoute, netzwerk: state.netzwerk }));
    const edges = prev.edges.map(({ zIndex: _, selected: _s, ...rest }) => ({ ...rest, zIndex: 0 })) as typeof prev.edges;
    const restoreAutoRoute = prev.autoRoute !== undefined ? { autoRoute: prev.autoRoute } : {};
    // Staged port-edit conflicts describe cables in the state being replaced — acting on
    // them against the restored state would disconnect or flag valid cables (#306).
    set({ nodes: prev.nodes, edges, pages: prev.pages ?? state.pages, bundles: prev.bundles ?? state.bundles, netzwerk: prev.netzwerk ?? state.netzwerk, ...restoreAutoRoute, pendingPortEditConflicts: null, undoSize: undoStack.length, redoSize: redoStack.length });
    get().saveToLocalStorage();
  },

  redo: () => {
    const next = redoStack.pop();
    if (!next) return;
    const state = get();
    undoStack.push(structuredClone({ nodes: state.nodes, edges: state.edges, pages: state.pages, bundles: state.bundles, autoRoute: state.autoRoute, netzwerk: state.netzwerk }));
    const edges = next.edges.map(({ zIndex: _, selected: _s, ...rest }) => ({ ...rest, zIndex: 0 })) as typeof next.edges;
    const restoreAutoRoute = next.autoRoute !== undefined ? { autoRoute: next.autoRoute } : {};
    // Redoing a port edit re-applies it, so the conflicts undo cleared have to come
    // back with it — otherwise the invalid cables land with no dialog (#326).
    const conflicts = revalidateRestoredState(state.nodes, next.nodes, edges);
    set({ nodes: next.nodes, edges, pages: next.pages ?? state.pages, bundles: next.bundles ?? state.bundles, netzwerk: next.netzwerk ?? state.netzwerk, ...restoreAutoRoute, pendingPortEditConflicts: conflicts.length > 0 ? conflicts : null, undoSize: undoStack.length, redoSize: redoStack.length });
    get().saveToLocalStorage();
  },

  canUndo: () => undoStack.length > 0,
  canRedo: () => redoStack.length > 0,

  selectAll: () => {
    const state = get();
    set({
      nodes: state.nodes.map((n) => ({ ...n, selected: n.type !== "room" })),
      edges: state.edges.map((e) => ({ ...e, selected: true })),
    });
  },

  selectEdges: (ids) => {
    const want = new Set(ids);
    const state = get();
    set({
      nodes: state.nodes.some((n) => n.selected) ? state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)) : state.nodes,
      edges: state.edges.map((e) => {
        const sel = want.has(e.id);
        return e.selected === sel ? e : { ...e, selected: sel };
      }),
    });
  },

  addCustomTemplate: (template) => {
    const updated = [...withStoredCustomTemplates(get().customTemplates), template];
    const order = [...withStoredCustomTemplateOrder(get().customTemplateOrder), templateKey(template)];
    set({ customTemplates: updated, customTemplateOrder: order });
    saveCustomTemplates(updated);
    saveCustomTemplateMeta({ groups: get().customTemplateGroups, order, groupAssignments: get().customTemplateGroupAssignments });
    templateSink?.({ kind: "add", template });
  },

  updateCustomTemplate: (id, template) => {
    const before = withStoredCustomTemplates(get().customTemplates);
    const previous = before.find((t) => t.id === id);
    const updated = before.map((t) => (t.id === id ? template : t));
    set({ customTemplates: updated });
    saveCustomTemplates(updated);
    if (!previous) return;
    templateSink?.({
      kind: "update",
      key: id,
      template,
      undo: () => {
        // Only while this change is still what the library holds — a later edit wins. Compared
        // by content: the stored list is read back from localStorage as fresh objects.
        const now = withStoredCustomTemplates(get().customTemplates);
        const sent = JSON.stringify(template);
        if (!now.some((t) => t.id === id && JSON.stringify(t) === sent)) return;
        const restored = now.map((t) => (t.id === id ? previous : t));
        set({ customTemplates: restored });
        saveCustomTemplates(restored);
      },
    });
  },

  addOwnedGear: (template, quantity = 1) => {
    const normalizedQuantity = Math.max(1, Math.floor(quantity));
    const key = templateKey(template);
    const current = get().ownedGear;
    // Build a new array immutably (mirrors updateOwnedGearQuantity). Mutating the matched item's
    // quantity in place would clobber the live state object before set().
    // Target the FIRST match only, exactly like the previous find()-based code: load/import paths
    // take `ownedGear` verbatim, so a hand-edited file can carry two rows with the same key, and a
    // blanket map() would bump both.
    const index = current.findIndex((item) => templateKey(item.template) === key);
    const ownedGear =
      index === -1
        ? [...current, { template: structuredClone(template), quantity: normalizedQuantity }]
        : [
            ...current.slice(0, index),
            { ...current[index], quantity: current[index].quantity + normalizedQuantity },
            ...current.slice(index + 1),
          ];
    set({ ownedGear, showOwnedGearPane: true });
    get().saveToLocalStorage();
  },

  setOwnedGear: (items) => {
    const ownedGear = items
      .map((item) => ({
        template: structuredClone(item.template),
        quantity: Math.max(1, Math.floor(item.quantity)),
      }))
      .filter((item) => item.template && item.quantity > 0);
    set({ ownedGear, showOwnedGearPane: true });
    get().saveToLocalStorage();
  },

  updateOwnedGearQuantity: (key, quantity) => {
    const nextQuantity = Math.max(0, Math.floor(quantity));
    const ownedGear = nextQuantity === 0
      ? get().ownedGear.filter((item) => templateKey(item.template) !== key)
      : get().ownedGear.map((item) =>
          templateKey(item.template) === key
            ? { ...item, quantity: nextQuantity }
            : item,
        );
    set({ ownedGear });
    get().saveToLocalStorage();
  },

  removeOwnedGear: (key) => {
    set({ ownedGear: get().ownedGear.filter((item) => templateKey(item.template) !== key) });
    get().saveToLocalStorage();
  },

  setShowOwnedGearPane: (show) => {
    set({
      showOwnedGearPane: show,
      libraryActiveTab: show ? get().libraryActiveTab : "devices",
    });
    get().saveToLocalStorage();
  },

  setLibraryActiveTab: (tab) => {
    set({ libraryActiveTab: tab });
    get().saveToLocalStorage();
  },

  removeCustomTemplate: (key) => {
    const before = withStoredCustomTemplates(get().customTemplates);
    const beforeOrder = withStoredCustomTemplateOrder(get().customTemplateOrder);
    const index = before.findIndex((t) => templateKey(t) === key);
    const removed = index >= 0 ? before[index] : undefined;
    const orderIndex = beforeOrder.indexOf(key);
    const groupId = get().customTemplateGroupAssignments[key];
    const updated = before.filter((t) => templateKey(t) !== key);
    const order = beforeOrder.filter((k) => k !== key);
    const { [key]: _, ...groupAssignments } = get().customTemplateGroupAssignments;
    set({ customTemplates: updated, customTemplateOrder: order, customTemplateGroupAssignments: groupAssignments });
    saveCustomTemplates(updated);
    saveCustomTemplateMeta({ groups: get().customTemplateGroups, order, groupAssignments });
    if (!removed) return;
    templateSink?.({
      kind: "remove",
      key,
      template: removed,
      undo: () => {
        // Back where it was, unless it came back some other way meanwhile.
        const now = withStoredCustomTemplates(get().customTemplates);
        if (now.some((t) => templateKey(t) === key)) return;
        const templates = [...now];
        templates.splice(Math.min(index, templates.length), 0, removed);
        const nowOrder = withStoredCustomTemplateOrder(get().customTemplateOrder).filter((k) => k !== key);
        nowOrder.splice(orderIndex >= 0 ? Math.min(orderIndex, nowOrder.length) : nowOrder.length, 0, key);
        const assignments = groupId ? { ...get().customTemplateGroupAssignments, [key]: groupId } : get().customTemplateGroupAssignments;
        set({ customTemplates: templates, customTemplateOrder: nowOrder, customTemplateGroupAssignments: assignments });
        saveCustomTemplates(templates);
        saveCustomTemplateMeta({ groups: get().customTemplateGroups, order: nowOrder, groupAssignments: assignments });
      },
    });
  },

  clearAllCustomTemplates: () => {
    set({
      customTemplates: [],
      customTemplateOrder: [],
      customTemplateGroups: [],
      customTemplateGroupAssignments: {},
    });
    saveCustomTemplates([]);
    saveCustomTemplateMeta({ groups: [], order: [], groupAssignments: {} });
  },

  // Custom template organization (#62)
  reorderCustomTemplate: (key, targetIndex) => {
    const order = get().customTemplateOrder.filter((k) => k !== key);
    order.splice(targetIndex, 0, key);
    set({ customTemplateOrder: order });
    saveCustomTemplateMeta({ groups: get().customTemplateGroups, order, groupAssignments: get().customTemplateGroupAssignments });
  },

  moveCustomTemplateToGroup: (key, groupId) => {
    const groupAssignments = { ...get().customTemplateGroupAssignments };
    if (groupId) {
      groupAssignments[key] = groupId;
    } else {
      delete groupAssignments[key];
    }
    set({ customTemplateGroupAssignments: groupAssignments });
    saveCustomTemplateMeta({ groups: get().customTemplateGroups, order: get().customTemplateOrder, groupAssignments });
  },

  addCustomTemplateGroup: (label) => {
    const id = `group-${Date.now()}`;
    const groups = [...get().customTemplateGroups, { id, label }];
    set({ customTemplateGroups: groups });
    saveCustomTemplateMeta({ groups, order: get().customTemplateOrder, groupAssignments: get().customTemplateGroupAssignments });
    return id;
  },

  removeCustomTemplateGroup: (groupId) => {
    const groups = get().customTemplateGroups.filter((g) => g.id !== groupId);
    const groupAssignments = { ...get().customTemplateGroupAssignments };
    for (const [dt, gid] of Object.entries(groupAssignments)) {
      if (gid === groupId) delete groupAssignments[dt];
    }
    set({ customTemplateGroups: groups, customTemplateGroupAssignments: groupAssignments });
    saveCustomTemplateMeta({ groups, order: get().customTemplateOrder, groupAssignments });
  },

  renameCustomTemplateGroup: (groupId, label) => {
    const groups = get().customTemplateGroups.map((g) => g.id === groupId ? { ...g, label } : g);
    set({ customTemplateGroups: groups });
    saveCustomTemplateMeta({ groups, order: get().customTemplateOrder, groupAssignments: get().customTemplateGroupAssignments });
  },

  reorderCustomTemplateGroup: (groupId, newIndex) => {
    const groups = get().customTemplateGroups.filter((g) => g.id !== groupId);
    const group = get().customTemplateGroups.find((g) => g.id === groupId);
    if (!group) return;
    groups.splice(newIndex, 0, group);
    set({ customTemplateGroups: groups });
    saveCustomTemplateMeta({ groups, order: get().customTemplateOrder, groupAssignments: get().customTemplateGroupAssignments });
  },

  toggleCustomGroupCollapsed: (groupId) => {
    const groups = get().customTemplateGroups.map((g) =>
      g.id === groupId ? { ...g, collapsed: !g.collapsed } : g,
    );
    set({ customTemplateGroups: groups });
    saveCustomTemplateMeta({ groups, order: get().customTemplateOrder, groupAssignments: get().customTemplateGroupAssignments });
  },

  // Category order (#62)
  reorderCategory: (category, targetIndex) => {
    // Build from current order or default
    const current = get().categoryOrder;
    const arr = current ? [...current] : [...CATEGORY_ORDER_DEFAULT];
    const fromIndex = arr.indexOf(category);
    if (fromIndex === -1) return;
    arr.splice(fromIndex, 1);
    arr.splice(targetIndex, 0, category);
    set({ categoryOrder: arr });
    saveCategoryOrder(arr);
  },

  resetCategoryOrder: () => {
    set({ categoryOrder: null });
    saveCategoryOrder(null);
  },

  dismissIncompatibleDialog: () => {
    set({ pendingIncompatibleConnection: null });
  },

  forceIncompatibleConnection: () => {
    const state = get();
    const pending = state.pendingIncompatibleConnection;
    if (!pending) return;
    // An edge's sourceHandle only resolves against source-type handles, and a strict
    // `input` port renders target-only — a connection drawn from one sits in the
    // model but never appears (#310). Flip the ends so the drawable port is the
    // source; with two strict inputs no orientation is drawable, so refuse outright
    // (onConnect keeps that pair from ever staging, this guards other callers).
    const flip = pending.sourcePort.direction === "input";
    if (flip && pending.targetPort.direction === "input") {
      set({ pendingIncompatibleConnection: null });
      return;
    }
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const incompatibleData: ConnectionData = {
      signalType: (flip ? pending.targetPort : pending.sourcePort).signalType,
      connectorMismatch: true,
      allowIncompatible: true,
    };
    const existingEdges = ensureUniqueEdgeIds(state.edges);
    const newEdge: ConnectionEdge = {
      id: nextEdgeId(existingEdges),
      source: flip ? pending.connection.target : pending.connection.source,
      target: flip ? pending.connection.source : pending.connection.target,
      sourceHandle: flip ? pending.connection.targetHandle : pending.connection.sourceHandle,
      targetHandle: flip ? pending.connection.sourceHandle : pending.connection.targetHandle,
      data: incompatibleData,
      style: {
        stroke: resolveEdgeStroke(incompatibleData),
        strokeWidth: 2,
      },
    };

    set({
      nodes: existingEdges === state.edges ? state.nodes : reconcileWaypointNodes(state.nodes, existingEdges),
      edges: [...existingEdges, newEdge],
      pendingIncompatibleConnection: null,
    });
    // "Connect anyway" is the same drawn connection the user started, so it obeys the
    // same default (#353). The adapter-insertion path below deliberately does not: it
    // produces two connections around a device the user never placed, and stubbing
    // both would put four stub labels and a floating adapter where one link belongs.
    if (!applyDefaultConnectionType(newEdge.id)) get().saveToLocalStorage();
    warnNewExclusiveConflicts(state.edges);
  },

  insertAdapterBetween: (template) => {
    const state = get();
    const pending = state.pendingIncompatibleConnection;
    if (!pending) return false;
    pushUndo({ nodes: state.nodes, edges: state.edges });

    // Resolve source and target device absolute positions for midpoint
    const sourceNode = state.nodes.find((n) => n.id === pending.connection.source);
    const targetNode = state.nodes.find((n) => n.id === pending.connection.target);
    if (!sourceNode || !targetNode) {
      undoFailedPush();
      set({ pendingIncompatibleConnection: null, undoSize: undoStack.length });
      return false;
    }

    // Compute absolute positions, walking the full parent chain so devices
    // inside a rack inside a room resolve correctly.
    const adapterNodeMap = new Map(state.nodes.map((n) => [n.id, n]));
    const absPos = (node: SchematicNode): { x: number; y: number } => {
      let x = node.position.x;
      let y = node.position.y;
      let pid: string | undefined = node.parentId;
      while (pid) {
        const parent = adapterNodeMap.get(pid);
        if (!parent) break;
        x += parent.position.x;
        y += parent.position.y;
        pid = parent.parentId;
      }
      return { x, y };
    };

    const srcAbs = absPos(sourceNode);
    const tgtAbs = absPos(targetNode);
    // Same width fallback chain the placement search below uses, so the midpoint it
    // aims for and the boxes it tests agree about how wide an unmeasured device is.
    const deviceWidth = (n: SchematicNode) =>
      n.measured?.width ?? (n.width as number) ?? (n.style?.width as number) ?? DEVICE_W_EST;
    const srcW = deviceWidth(sourceNode);
    const tgtW = deviceWidth(targetNode);

    // Midpoint between the right edge of the left device and left edge of the right device
    // (or just center-to-center if they're stacked vertically)
    const srcCenterX = srcAbs.x + srcW / 2;
    const tgtCenterX = tgtAbs.x + tgtW / 2;
    // Port rows, not a flat 48px: the same estimate the placement search below uses to
    // size neighbours, so the row it aims for is the row the cable actually runs on.
    const srcCenterY = srcAbs.y + (sourceNode.measured?.height ?? estimateDeviceHeight(sourceNode)) / 2;
    const tgtCenterY = tgtAbs.y + (targetNode.measured?.height ?? estimateDeviceHeight(targetNode)) / 2;

    const idealAbsX = Math.round(((srcCenterX + tgtCenterX) / 2) / GRID_SIZE) * GRID_SIZE;
    const idealAbsY = Math.round(((srcCenterY + tgtCenterY) / 2) / GRID_SIZE) * GRID_SIZE;

    // If both are in the same room, parent the adapter there too
    const adapterParentId = (sourceNode.parentId && sourceNode.parentId === targetNode.parentId)
      ? sourceNode.parentId : undefined;

    // Everything below works in the adapter's own frame: parent-relative when it is
    // parented, absolute when it isn't. The offset walks the full parent chain so a
    // room nested in another room resolves like every other coordinate here.
    const adapterParent = adapterParentId ? adapterNodeMap.get(adapterParentId) : undefined;
    const parentOrigin = adapterParent ? absPos(adapterParent) : { x: 0, y: 0 };

    const idealX = Math.round((idealAbsX - parentOrigin.x) / GRID_SIZE) * GRID_SIZE;
    const idealY = Math.round((idealAbsY - parentOrigin.y) / GRID_SIZE) * GRID_SIZE;

    // Create adapter device
    const preset = template.id ? state.templatePresets[template.id] : undefined;
    let adapterPorts: Port[];
    let hiddenPorts: string[] | undefined;
    let color = template.color;

    if (preset) {
      const cloned = clonePorts(preset.ports);
      const idMap = new Map<string, string>();
      preset.ports.forEach((p, i) => { idMap.set(p.id, cloned[i].id); });
      adapterPorts = cloned;
      hiddenPorts = preset.hiddenPorts?.map((id) => idMap.get(id) ?? id).filter((id) => cloned.some((p) => p.id === id));
      color = preset.color ?? template.color;
    } else {
      adapterPorts = clonePorts(template.ports);
    }

    // An auto-inserted adapter is a new device like any other, so it resolves its header
    // color the same way — preset, then template, then the two defaults (#354).
    const adapterHeaderColor = resolveDeviceHeaderColor(
      preset?.headerColor,
      template.headerColor,
      state.defaultDeviceHeaderColor,
      state.appDefaultDeviceHeaderColor,
    );

    const adapterId = nextNodeId();
    let adapterNode: DeviceNode = {
      id: adapterId,
      type: "device",
      position: { x: idealX, y: idealY },
      ...(adapterParentId ? { parentId: adapterParentId } : {}),
      data: stampNewDevice({ // a new device like any other (#418)
        label: template.label,
        deviceType: template.deviceType,
        ports: adapterPorts,
        color,
        ...(adapterHeaderColor ? { headerColor: adapterHeaderColor } : {}),
        baseLabel: template.label,
        model: template.label,
        ...(template.shortName ? { shortName: template.shortName } : {}),
        ...(template.id ? { templateId: template.id } : {}),
        ...(template.version ? { templateVersion: template.version } : {}),
        ...(template.manufacturer ? { manufacturer: template.manufacturer } : {}),
        ...(template.modelNumber ? { modelNumber: template.modelNumber } : {}),
        ...(template.referenceUrl ? { referenceUrl: template.referenceUrl } : {}),
        ...(template.installCable ? { installCable: template.installCable } : {}),
        ...(template.installNotes ? { installNotes: template.installNotes } : {}),
        ...(template.planSymbol ? { planSymbol: { ...template.planSymbol } } : {}),
        ...(template.speakerLoad ? { speakerLoad: { ...template.speakerLoad } } : {}),
        ...(template.ampLoad ? { ampLoad: { ...template.ampLoad } } : {}),
        ...(template.category ? { category: template.category } : {}),
        ...(hiddenPorts && hiddenPorts.length > 0 ? { hiddenPorts } : {}),
      }),
    };

    // Move the adapter off the midpoint if devices are already sitting there. Every
    // neighbour is re-checked against every candidate slot, on both axes: the old
    // single pass only moved along X and never revisited a device it had cleared, so
    // it could push the adapter straight onto one it had already checked (#363).
    //
    // Every device on the page is an obstacle, resolved into the adapter's own frame.
    // The old loop only looked at devices sharing the adapter's parent, which meant
    // that on the ordinary cross-room drag — endpoints in two different rooms, so the
    // adapter is unparented — the filter matched nothing and the adapter dropped
    // straight onto whatever room-parented device happened to sit at the midpoint.
    //
    // Heights come from the shared port-row estimate — the flat 48px guess used to
    // miss an overlap outright whenever a neighbour's first port row was the part
    // being covered — and sizes follow the same fallback chain snapUtils uses, so a
    // device carrying an explicit size but no measurement yet is not guessed at.
    const deviceBox = (n: SchematicNode) => {
      const abs = absPos(n);
      return {
        x: abs.x - parentOrigin.x,
        y: abs.y - parentOrigin.y,
        w: deviceWidth(n),
        h: n.measured?.height ?? (n.height as number) ?? (n.style?.height as number) ?? estimateDeviceHeight(n),
      };
    };
    // Stub tags and text stubs are obstacles too (#371): they sit near the cable path,
    // so the midpoint is exactly where one tends to be.
    // They are tag-sized, not device-sized, until React Flow measures them.
    const tagBox = (n: SchematicNode) => {
      const abs = absPos(n);
      return {
        x: abs.x - parentOrigin.x,
        y: abs.y - parentOrigin.y,
        w: n.measured?.width ?? STUB_W_EST,
        h: n.measured?.height ?? STUB_H_EST,
      };
    };
    const obstacles = state.nodes.flatMap((n) =>
      n.type === "device" ? [deviceBox(n)]
      : n.type === "stub-label" || n.type === "text-stub" ? [tagBox(n)]
      : [],
    );

    // Staying inside the parent room is more than cosmetic: room membership is
    // geometric (findBestEnclosingRoom), so an adapter parked outside the room it
    // claims is detached by the next reparent pass — silently changing which room it
    // is filed under in the room-grouped reports. Sizes use the same fallback order
    // that membership check does, so the two can't disagree about the room's edges.
    const roomBounds = adapterParent
      ? {
          x: 0,
          y: 0,
          w: adapterParent.measured?.width ?? (adapterParent.style?.width as number) ?? (adapterParent.width as number) ?? 400,
          h: adapterParent.measured?.height ?? (adapterParent.style?.height as number) ?? (adapterParent.height as number) ?? 300,
        }
      : undefined;

    adapterNode = {
      ...adapterNode,
      position: findFreeAdapterSlot(
        { x: idealX, y: idealY },
        { w: DEVICE_W_EST, h: estimateDeviceHeight(adapterNode) },
        obstacles,
        ADAPTER_GAP,
        roomBounds,
      ),
    };

    // Find matching ports on adapter, using the same resolver the matcher used so the
    // two can't disagree. Both resolvers also match the adapter used in reverse —
    // dragging Ethernet→USB onto a USB→Ethernet dongle, or USB-A→USB-C onto a
    // USB-C→USB-A one — so the two ends follow whichever orientation was matched.
    // A connector mismatch must resolve by connector: picking ports by signal type
    // alone would wire a USB-A→USB-C drag into the adapter's USB-C end and leave both
    // legs connector-mismatched. Signal resolution and the per-end finds remain as
    // fallbacks so a partially-matching adapter still wires the end it can, as before.
    let bridge =
      (pending.reason === "connector-mismatch" &&
      pending.sourcePort.connectorType &&
      pending.targetPort.connectorType
        ? resolveConnectorBridgePorts(
            { ports: adapterPorts },
            pending.sourcePort.connectorType,
            pending.targetPort.connectorType,
            pending.sourcePort.signalType,
          )
        : null) ??
      resolveSignalBridgePorts(
        { ports: adapterPorts },
        pending.sourcePort.signalType,
        pending.targetPort.signalType,
      );

    // A reversed match is the same physical part used in its other orientation:
    // signal enters the declared output side and leaves the declared input side.
    // Flip the instance's strict port directions to match, so the outgoing leg gets a
    // source-type handle on the adapter (a strict input renders target-only, and an
    // edge's sourceHandle only resolves against source handles, #310). A direction
    // swap already mirrors a strict port's rendered side, so only bidirectional and
    // passthrough ports need the `flipped` placement toggle (the same thing "Flip
    // all ports" does) for the legs to approach from facing sides instead of reading
    // as crossed. Handle IDs are unaffected: strict ports use the bare port ID
    // whichever direction they face, and bidirectional ports stay bidirectional.
    if (bridge?.reversed) {
      const sourceSideId = bridge.sourceSidePort.id;
      const targetSideId = bridge.targetSidePort.id;
      adapterPorts = adapterPorts.map((p) =>
        p.direction === "input" ? { ...p, direction: "output" as const }
        : p.direction === "output" ? { ...p, direction: "input" as const }
        : { ...p, flipped: !p.flipped || undefined });
      adapterNode = {
        ...adapterNode,
        data: { ...adapterNode.data, ports: adapterPorts },
      };
      bridge = {
        reversed: true,
        sourceSidePort: adapterPorts.find((p) => p.id === sourceSideId)!,
        targetSidePort: adapterPorts.find((p) => p.id === targetSideId)!,
      };
    }

    const adapterInput = bridge?.sourceSidePort ?? adapterPorts.find(
      (p) => (p.direction === "input" || p.direction === "bidirectional") && p.signalType === pending.sourcePort.signalType,
    );
    const adapterOutput = bridge?.targetSidePort ?? adapterPorts.find(
      (p) => (p.direction === "output" || p.direction === "bidirectional") && p.signalType === pending.targetPort.signalType,
    );

    // Replacing an existing cable must be atomic (#306): a project preset can reshape
    // the adapter's ports out from under the template the dialog matched against, and
    // committing with an unresolved leg would silently delete the user's cable. Leave
    // the cable and state untouched and report failure so the caller can re-offer the
    // remaining resolutions.
    if (pending.replaceEdgeId && (!adapterInput || !adapterOutput)) {
      undoFailedPush();
      set({ pendingIncompatibleConnection: null, undoSize: undoStack.length });
      return false;
    }

    // A drawn leg must put its edge source on a source-type handle: React Flow
    // resolves sourceHandle only against handleBounds.source (ConnectionMode.Loose
    // relaxes the target end only), and DeviceNode renders a strict `input` port as a
    // target-only handle. Leg 1 draws source device → adapter, so the device source
    // port must not be a strict input; leg 2 draws adapter → device, so the
    // adapter-side port must not be. The reversed flip above guarantees the latter
    // for bridge matches — this guard covers the fallback port resolution and direct
    // callers, refusing whole rather than committing an adapter the canvas can only
    // half-draw (#310).
    if ((adapterInput && pending.sourcePort.direction === "input") ||
        (adapterOutput && adapterOutput.direction === "input")) {
      undoFailedPush();
      set({ pendingIncompatibleConnection: null, undoSize: undoStack.length });
      return false;
    }

    // Replacing an existing connection (#306): the invalid cable makes way for the adapter legs
    const existingEdges = ensureUniqueEdgeIds(
      pending.replaceEdgeId ? state.edges.filter((e) => e.id !== pending.replaceEdgeId) : state.edges,
    );
    const newEdges: ConnectionEdge[] = [];

    if (adapterInput) {
      // A strict `input` port renders as a target-only handle, but ConnectionMode.Loose
      // lets a targetHandle resolve against source handles too — so the incoming leg is
      // safe whichever direction the adapter was matched in.
      const inputHandle = adapterInput.direction === "bidirectional" ? `${adapterInput.id}-in` : adapterInput.id;
      const inputData: ConnectionData = {
        signalType: pending.sourcePort.signalType,
        ...(!areConnectorsCompatible(pending.sourcePort.connectorType, adapterInput.connectorType) ? { connectorMismatch: true } : {}),
        ...(adapterInput.directAttach ? { directAttach: true } : {}),
      };
      newEdges.push({
        id: nextEdgeId([...existingEdges, ...newEdges]),
        source: pending.connection.source,
        target: adapterId,
        sourceHandle: pending.connection.sourceHandle,
        targetHandle: inputHandle,
        data: inputData,
        style: {
          stroke: resolveEdgeStroke(inputData),
          strokeWidth: adapterInput.directAttach ? 1 : 2,
        },
      });
    }

    if (adapterOutput) {
      const outputHandle = adapterOutput.direction === "bidirectional" ? `${adapterOutput.id}-out` : adapterOutput.id;
      const outputData: ConnectionData = {
        signalType: pending.targetPort.signalType,
        ...(!areConnectorsCompatible(adapterOutput.connectorType, pending.targetPort.connectorType) ? { connectorMismatch: true } : {}),
        ...(adapterOutput.directAttach ? { directAttach: true } : {}),
      };
      // Always drawn adapter → device: the reversed flip above guarantees the adapter
      // side is a source-type handle, and the device end resolves under
      // ConnectionMode.Loose whatever its direction (target handles fall back to
      // source bounds). One inbound and one outbound leg is also the shape the
      // hide-adapters virtual-edge builder collapses.
      newEdges.push({
        id: nextEdgeId([...existingEdges, ...newEdges]),
        source: adapterId,
        target: pending.connection.target,
        sourceHandle: outputHandle,
        targetHandle: pending.connection.targetHandle,
        data: outputData,
        style: {
          stroke: resolveEdgeStroke(outputData),
          strokeWidth: adapterOutput.directAttach ? 1 : 2,
        },
      });
    }

    const updatedNodes = renumberNodes([...state.nodes, adapterNode]);
    set({
      nodes: existingEdges === state.edges
        ? updatedNodes
        : reconcileWaypointNodes(updatedNodes, [...existingEdges, ...newEdges]),
      edges: [...existingEdges, ...newEdges],
      pendingIncompatibleConnection: null,
    });
    get().saveToLocalStorage();
    warnNewExclusiveConflicts(state.edges);
    return true;
  },

  resolvePortEditConflict: (edgeId, action, adapterTemplate) => {
    const state = get();
    const conflicts = state.pendingPortEditConflicts;
    const conflict = conflicts?.find((c) => c.edgeId === edgeId);
    if (!conflict) return;
    const remaining = conflicts!.filter((c) => c.edgeId !== edgeId);
    const rest = remaining.length > 0 ? remaining : null;

    if (action === "adapter") {
      if (!adapterTemplate || conflict.reason === "incompatible") return;
      // Reuse the adapter auto-insert machinery: stage the pair as a pending
      // connection that replaces the invalid cable (insertAdapterBetween pushes undo).
      // insertAdapterBetween reads connectorType/signalType off the pending ports for
      // bridge resolution and leg mismatch flags, so hand it the effective face
      // connector and signal — a passthrough Port's own connectorType is not the
      // connector this cable mates with.
      set({
        pendingIncompatibleConnection: {
          connection: {
            source: conflict.source,
            target: conflict.target,
            sourceHandle: conflict.sourceHandle,
            targetHandle: conflict.targetHandle,
          },
          sourcePort: { ...conflict.sourcePort, connectorType: conflict.sourceConnector, signalType: conflict.sourceSignal },
          targetPort: { ...conflict.targetPort, connectorType: conflict.targetConnector, signalType: conflict.targetSignal },
          reason: conflict.reason,
          replaceEdgeId: conflict.edgeId,
        },
      });
      // The replace path is atomic: on failure the cable is untouched, so keep the
      // conflict listed — marked, so the dialog can say the adapter didn't fit.
      if (get().insertAdapterBetween(adapterTemplate)) {
        set({ pendingPortEditConflicts: rest });
      } else {
        set({
          pendingPortEditConflicts: conflicts!.map((c) =>
            c.edgeId === edgeId ? { ...c, adapterFailed: true } : c,
          ),
        });
      }
      return;
    }

    pushUndo({ nodes: state.nodes, edges: state.edges });
    if (action === "disconnect") {
      const newEdges = state.edges.filter((e) => e.id !== edgeId);
      set({
        edges: newEdges,
        nodes: reconcileWaypointNodes(state.nodes, newEdges),
        pendingPortEditConflicts: rest,
      });
    } else {
      // keep — flag the connection as a known mismatch so it renders as knowingly-wrong
      set({
        edges: state.edges.map((e) => {
          if (e.id !== edgeId) return e;
          const nextData: ConnectionData = {
            ...e.data!,
            signalType: conflict.sourceSignal,
            connectorMismatch: true,
          };
          return { ...e, data: nextData, style: { ...e.style, stroke: resolveEdgeStroke(nextData) } };
        }),
        pendingPortEditConflicts: rest,
      });
    }
    get().saveToLocalStorage();
  },

  resolveAllPortEditConflicts: (action) => {
    const state = get();
    const conflicts = state.pendingPortEditConflicts;
    if (!conflicts || conflicts.length === 0) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const byEdgeId = new Map(conflicts.map((c) => [c.edgeId, c]));
    if (action === "disconnect") {
      const newEdges = state.edges.filter((e) => !byEdgeId.has(e.id));
      set({
        edges: newEdges,
        nodes: reconcileWaypointNodes(state.nodes, newEdges),
        pendingPortEditConflicts: null,
      });
    } else {
      set({
        edges: state.edges.map((e) => {
          const c = byEdgeId.get(e.id);
          if (!c) return e;
          const nextData: ConnectionData = {
            ...e.data!,
            signalType: c.sourceSignal,
            connectorMismatch: true,
          };
          return { ...e, data: nextData, style: { ...e.style, stroke: resolveEdgeStroke(nextData) } };
        }),
        pendingPortEditConflicts: null,
      });
    }
    get().saveToLocalStorage();
  },

  dismissPortEditConflicts: () => {
    set({ pendingPortEditConflicts: null });
  },

  setPrintView: (v) => { set({ printView: v }); },
  setPrintPaperId: (id) => { set({ printPaperId: id }); get().saveToLocalStorage(); },
  setPrintOrientation: (o) => { set({ printOrientation: o }); get().saveToLocalStorage(); },
  setPrintScale: (s) => { set({ printScale: Math.max(0.25, Math.min(2, s)) }); get().saveToLocalStorage(); },
  setPrintCustomWidthIn: (w) => { set({ printCustomWidthIn: Math.max(1, w) }); get().saveToLocalStorage(); },
  setPrintCustomHeightIn: (h) => { set({ printCustomHeightIn: Math.max(1, h) }); get().saveToLocalStorage(); },
  setPrintOriginOffset: (x, y) => { set({ printOriginOffsetX: x, printOriginOffsetY: y }); get().saveToLocalStorage(); },
  setPrintTitleBlockEnabled: (v) => { set({ printTitleBlockEnabled: v }); get().saveToLocalStorage(); },
  setColorKeyEnabled: (v) => { set({ colorKeyEnabled: v }); get().saveToLocalStorage(); },
  setColorKeyCorner: (c) => { set({ colorKeyCorner: c }); get().saveToLocalStorage(); },
  setColorKeyColumns: (n) => { set({ colorKeyColumns: Math.max(1, Math.min(4, n)) }); get().saveToLocalStorage(); },
  setColorKeyPage: (p) => { set({ colorKeyPage: p }); get().saveToLocalStorage(); },
  setColorKeyOverrides: (o) => { set({ colorKeyOverrides: o && Object.keys(o).length > 0 ? o : undefined }); get().saveToLocalStorage(); },
  setCableCost: (key, cost) => {
    const current = { ...get().cableCosts };
    if (cost == null || cost <= 0) { delete current[key]; } else { current[key] = cost; }
    set({ cableCosts: Object.keys(current).length > 0 ? current : undefined });
    get().saveToLocalStorage();
  },
  setRoomDistance: (roomIdA, roomIdB, distance) => {
    if (roomIdA === roomIdB) return;
    const current = { ...(get().roomDistances ?? {}) };
    const key = pairKey(roomIdA, roomIdB);
    if (distance == null || !Number.isFinite(distance) || distance <= 0) {
      delete current[key];
    } else {
      current[key] = distance;
    }
    set({ roomDistances: Object.keys(current).length > 0 ? current : undefined });
    get().saveToLocalStorage();
  },
  clearRoomDistance: (roomIdA, roomIdB) => {
    get().setRoomDistance(roomIdA, roomIdB, undefined);
  },
  setDistanceSettings: (partial) => {
    const merged: DistanceSettings = {
      ...DEFAULT_DISTANCE_SETTINGS,
      ...(get().distanceSettings ?? {}),
      ...partial,
    };
    // Clamp slack values so UI-typed garbage never propagates.
    if (!Number.isFinite(merged.slackPercent) || merged.slackPercent < 0) merged.slackPercent = 0;
    if (!Number.isFinite(merged.slackFixed) || merged.slackFixed < 0) merged.slackFixed = 0;
    set({ distanceSettings: merged });
    get().saveToLocalStorage();
  },
  setKabelEinstellungen: (partial) => {
    const merged: KabelEinstellungen = { ...DEFAULT_KABEL_EINSTELLUNGEN, ...(get().kabelEinstellungen ?? {}), ...partial };
    for (const k of ["zuschlagProzent", "zuschlagEndeM", "zoneAbstandM"] as const) {
      if (!Number.isFinite(merged[k]) || merged[k] < 0) merged[k] = DEFAULT_KABEL_EINSTELLUNGEN[k];
    }
    set({ kabelEinstellungen: merged });
    get().saveToLocalStorage();
  },
  setNetzwerkEinstellungen: (patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const netzwerk: NetzwerkEinstellungen = { ...state.netzwerk, ...patch, vlans: state.netzwerk.vlans };
    for (const k of Object.keys(netzwerk) as (keyof NetzwerkEinstellungen)[]) if (netzwerk[k] === undefined || netzwerk[k] === "") delete netzwerk[k];
    set({ netzwerk });
    get().saveToLocalStorage();
  },
  addNetzwerkVlan: (profil) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const vlan = vlanAusProfil(state.netzwerk, profil);
    set({ netzwerk: { ...state.netzwerk, vlans: [...state.netzwerk.vlans, vlan] } });
    get().saveToLocalStorage();
    return vlan.key;
  },
  updateNetzwerkVlan: (key, patch, auchItWerte) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ netzwerk: vlanAendern(state.netzwerk, key, patch, auchItWerte) });
    get().saveToLocalStorage();
  },
  removeNetzwerkVlan: (key) => {
    const state = get();
    const benutzt = state.nodes.some((n) => n.type === "device" && (n.data as DeviceData).ports.some((p) => p.networkConfig?.vlanKey === key));
    if (benutzt) return false;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const netzwerk = { ...state.netzwerk, vlans: state.netzwerk.vlans.filter((v) => v.key !== key) };
    if (netzwerk.wlanNativIn === key) delete netzwerk.wlanNativIn;
    set({ netzwerk });
    get().saveToLocalStorage();
    return true;
  },
  addStandardVlans: () => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const netz = standardVlansErgaenzen(state.netzwerk, state.nodes);
    const r = vorbelegen(state.nodes, netz);
    set({ netzwerk: r.netz, nodes: r.nodes });
    get().saveToLocalStorage();
  },
  setSwitchPort: (nodeId, portId, patch) => {
    const state = get();
    const node = state.nodes.find((n) => n.id === nodeId && n.type === "device");
    if (!node) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const ports = (node.data as DeviceData).ports.map((p) => {
      if (p.id !== portId) return p;
      const cfg: SwitchPortConfig = { ...(p.switchPort ?? { modus: "aus" }), ...patch, manuell: true };
      for (const k of Object.keys(cfg) as (keyof SwitchPortConfig)[]) if (cfg[k] === undefined || cfg[k] === "") delete cfg[k];
      return { ...p, switchPort: cfg };
    });
    set({ nodes: state.nodes.map((n) => (n.id === nodeId ? ({ ...n, data: { ...n.data, ports } } as DeviceNode) : n)) });
    get().saveToLocalStorage();
  },
  resetSwitchPorts: (nodeId, portIds) => {
    const state = get();
    const node = state.nodes.find((n) => n.id === nodeId && n.type === "device");
    if (!node) return;
    const want = portIds ? new Set(portIds) : undefined;
    let changed = false;
    const ports = (node.data as DeviceData).ports.map((p) => {
      if ((want && !want.has(p.id)) || !p.switchPort?.manuell) return p;
      changed = true;
      const { switchPort: _sp, ...rest } = p;
      return rest;
    });
    if (!changed) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ nodes: state.nodes.map((n) => (n.id === nodeId ? ({ ...n, data: { ...n.data, ports } } as DeviceNode) : n)) });
    get().saveToLocalStorage();
  },
  setSwitchConfig: (nodeId, patch) => {
    const state = get();
    const node = state.nodes.find((n) => n.id === nodeId && n.type === "device");
    if (!node) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const cfg: SwitchGeraetConfig = { ...((node.data as DeviceData).switchConfig ?? {}), ...patch };
    for (const k of Object.keys(cfg) as (keyof SwitchGeraetConfig)[]) {
      const v = cfg[k];
      if (v === undefined || v === "" || v === false || (Array.isArray(v) && v.length === 0)) delete cfg[k];
    }
    const data = { ...(node.data as DeviceData) };
    if (Object.keys(cfg).length > 0) data.switchConfig = cfg;
    else delete data.switchConfig;
    set({ nodes: state.nodes.map((n) => (n.id === nodeId ? ({ ...n, data } as DeviceNode) : n)) });
    get().saveToLocalStorage();
  },
  setPortVlan: (ports, vlanKey) => {
    const state = get();
    const wanted = new Set(ports);
    const nummer = vlanKey ? state.netzwerk.vlans.find((v) => v.key === vlanKey)?.nummer : undefined;
    let changed = false;
    const nodes = state.nodes.map((n) => {
      if (n.type !== "device") return n;
      const data = n.data as DeviceData;
      if (!data.ports.some((p) => wanted.has(`${n.id}:${p.id}`))) return n;
      const nextPorts = data.ports.map((p) => {
        if (!wanted.has(`${n.id}:${p.id}`) || p.networkConfig?.vlanKey === vlanKey) return p;
        changed = true;
        const nc = { ...p.networkConfig };
        if (vlanKey) nc.vlanKey = vlanKey;
        else delete nc.vlanKey;
        if (nummer !== undefined) nc.vlan = nummer;
        else delete nc.vlan;
        return { ...p, networkConfig: nc };
      });
      return { ...n, data: { ...data, ports: nextPorts } } as DeviceNode;
    });
    if (!changed) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ nodes });
    get().saveToLocalStorage();
  },
  setTitleBlock: (tb) => { set({ titleBlock: tb }); get().saveToLocalStorage(); },
  setCompanyProfile: (profile) => {
    // Editor-level so the next project starts with it, and into this project's autosave.
    try { localStorage.setItem(COMPANY_PROFILE_KEY, JSON.stringify(profile)); } catch { /* ignore */ }
    set({ companyProfile: profile });
    get().saveToLocalStorage();
  },
  setTitleBlockLayout: (layout) => { set({ titleBlockLayout: layout }); get().saveToLocalStorage(); },

  setSignalColors: (colors) => {
    const overrides = getSignalColorOverrides(colors);
    set({ signalColors: overrides });
    applySignalColors(colors);
    saveSignalColors(colors);
    get().saveToLocalStorage();
  },

  setSignalLineStyles: (styles) => {
    // Only store non-solid entries
    const clean: Partial<Record<SignalType, LineStyle>> = {};
    for (const [k, v] of Object.entries(styles)) {
      if (v && v !== "solid") clean[k as SignalType] = v;
    }
    set({ signalLineStyles: Object.keys(clean).length > 0 ? clean : undefined });
    get().saveToLocalStorage();
  },

  toggleSignalTypeVisibility: (type) => {
    const current = get().hiddenSignalTypes;
    const set_ = new Set(current ? current.split(",").filter(Boolean) : []);
    if (set_.has(type)) set_.delete(type);
    else set_.add(type);
    const next = [...set_].sort().join(",");
    set({ hiddenSignalTypes: next });
    get().saveToLocalStorage();
  },

  togglePinSignalTypeVisibility: (type) => {
    const current = get().hiddenPinSignalTypes;
    const set_ = new Set(current ? current.split(",").filter(Boolean) : []);
    if (set_.has(type)) set_.delete(type);
    else set_.add(type);
    const next = [...set_].sort().join(",");
    set({ hiddenPinSignalTypes: next });
    get().saveToLocalStorage();
  },

  setHideUnconnectedPorts: (hide) => {
    set({ hideUnconnectedPorts: hide });
    get().saveToLocalStorage();
  },

  setShowPortCounts: (show) => {
    set({ showPortCounts: show });
    get().saveToLocalStorage();
  },

  setTemplateHiddenSignals: (templateId, hidden) => {
    const current = get().templateHiddenSignals;
    if (hidden.length === 0) {
      const { [templateId]: _, ...rest } = current;
      set({ templateHiddenSignals: rest });
    } else {
      set({ templateHiddenSignals: { ...current, [templateId]: hidden } });
    }
    get().saveToLocalStorage();
  },

  setReportLayout: (key, layout) => {
    set({ reportLayouts: { ...get().reportLayouts, [key]: layout } });
    get().saveToLocalStorage();
  },

  updateDocumentType: (kind, def) => {
    const key = kind === "signal" ? "signals" : kind === "connector" ? "connectors" : "deviceTypes";
    const docTypes = get().documentTypes;
    const list = (docTypes[key] ?? []) as { id: string }[];
    if (!list.some((d) => d.id === def.id)) return;
    const next = normalizeTypeDefs({ ...docTypes, [key]: list.map((d) => (d.id === def.id ? def : d)) });
    set({ documentTypes: next });
    get().saveToLocalStorage();
  },

  setReportHiddenColumns: (tableId, columnIds) => {
    const next = { ...get().reportHiddenColumns };
    if (columnIds) next[tableId] = columnIds;
    else delete next[tableId];
    set({ reportHiddenColumns: next });
    get().saveToLocalStorage();
  },

  setGlobalReportHeaderLayout: (layout) => {
    set({ globalReportHeaderLayout: layout });
    get().saveToLocalStorage();
  },
  setGlobalReportFooterLayout: (layout) => {
    set({ globalReportFooterLayout: layout });
    get().saveToLocalStorage();
  },

  setEdgeHitboxSize: (size) => {
    set({ edgeHitboxSize: size });
    get().saveToLocalStorage();
  },

  showAllSignalTypes: () => {
    set({ hiddenSignalTypes: "", hiddenPinSignalTypes: "" });
    get().saveToLocalStorage();
  },

  setTemplatePreset: (templateId, preset) => {
    const current = get().templatePresets;
    if (preset === null) {
      const { [templateId]: _, ...rest } = current;
      set({ templatePresets: rest });
    } else {
      set({ templatePresets: { ...current, [templateId]: preset } });
    }
    get().saveToLocalStorage();
  },

  toggleFavoriteTemplate: (templateKey) => {
    const current = get().favoriteTemplates;
    const next = current.includes(templateKey)
      ? current.filter((k) => k !== templateKey)
      : [...current, templateKey];
    set({ favoriteTemplates: next });
    get().saveToLocalStorage();
  },

  setScrollConfig: (v) => {
    set({ scrollConfig: v });
    get().saveToLocalStorage();
  },

  setCableNamingScheme: (v) => {
    set({ cableNamingScheme: v });
    get().saveToLocalStorage();
  },

  setLabelCase: (mode) => {
    const state = get();
    set({ labelCase: mode });
    // Case changes label widths, so every fit-width device may resize (#418). The label
    // case is a preference, not an undoable edit, so the re-anchor isn't one either.
    settleFitWidthChanges(state.nodes, state.labelCase);
    get().saveToLocalStorage();
  },

  setPanMode: (mode) => {
    set({ panMode: mode });
    get().saveToLocalStorage();
  },

  setCurrency: (code) => {
    set({ currency: code });
    get().saveToLocalStorage();
  },

  setProjectStatus: (status) => {
    set({ status });
    get().saveToLocalStorage();
  },

  setShowLineJumps: (show) => {
    set({ showLineJumps: show });
    get().saveToLocalStorage();
  },

  setShowMinimap: (show) => {
    // Persisted to localStorage (editor preference), not the schematic file. (#210)
    try { localStorage.setItem(MINIMAP_PREF_KEY, show ? "1" : "0"); } catch { /* ignore */ }
    set({ showMinimap: show });
  },

  setMcpBridgeEnabled: (enabled) => {
    try { localStorage.setItem(MCP_ENABLED_KEY, enabled ? "1" : "0"); } catch { /* ignore */ }
    set({ mcpBridgeEnabled: enabled });
  },
  setMcpBridgeToken: (token) => {
    try { localStorage.setItem(MCP_TOKEN_KEY, token); } catch { /* ignore */ }
    set({ mcpBridgeToken: token });
  },
  setMcpBridgePort: (port) => {
    try { localStorage.setItem(MCP_PORT_KEY, String(port)); } catch { /* ignore */ }
    set({ mcpBridgePort: port });
  },
  setMcpBridgeMode: (mode) => {
    try { localStorage.setItem(MCP_MODE_KEY, mode); } catch { /* ignore */ }
    set({ mcpBridgeMode: mode });
  },
  setMcpRelayEnabled: (enabled) => {
    try { localStorage.setItem(MCP_RELAY_ENABLED_KEY, enabled ? "1" : "0"); } catch { /* ignore */ }
    set({ mcpRelayEnabled: enabled });
  },

  setShowFacePlateDetail: (show) => {
    set({ showFacePlateDetail: show });
    get().saveToLocalStorage();
  },

  setShowConnectionLabels: (show) => {
    set({ showConnectionLabels: show, showCableIdLabels: show });
    get().saveToLocalStorage();
  },

  setShowCableIdLabels: (show) => {
    set({ showCableIdLabels: show, showConnectionLabels: show });
    get().saveToLocalStorage();
  },

  setShowCustomLabels: (show) => {
    set({ showCustomLabels: show });
    get().saveToLocalStorage();
  },

  setShowCableLengthLabels: (show) => {
    set({ showCableLengthLabels: show });
    get().saveToLocalStorage();
  },

  setCableIdGap: (gap) => {
    set({ cableIdGap: gap });
    get().saveToLocalStorage();
  },

  setCableIdMidOffset: (offset) => {
    set({ cableIdMidOffset: offset });
    get().saveToLocalStorage();
  },

  setCableIdLabelMode: (mode) => {
    set({ cableIdLabelMode: mode });
    get().saveToLocalStorage();
  },

  setStubLabelShowArrow: (show) => {
    set({ stubLabelShowArrow: show });
    get().saveToLocalStorage();
  },

  setStubLabelShowPort: (show) => {
    set({ stubLabelShowPort: show });
    get().saveToLocalStorage();
  },

  setStubLabelShowRoom: (show) => {
    set({ stubLabelShowRoom: show });
    get().saveToLocalStorage();
  },

  setStubLabelPageMode: (mode) => {
    set({ stubLabelPageMode: mode });
    get().saveToLocalStorage();
  },

  setUseShortNames: (use) => {
    set({ useShortNames: use });
    get().saveToLocalStorage();
  },

  setWrapDeviceLabels: (wrap) => {
    set({ wrapDeviceLabels: wrap });
    get().saveToLocalStorage();
  },

  // The app-level default header color is an editor preference, so it goes to
  // localStorage rather than into the schematic file (#354). Neither setter touches
  // existing devices — the color is stamped at placement, not resolved at paint time.
  setAppDefaultDeviceHeaderColor: (color) => {
    const normalized = normalizeHeaderColor(color);
    set({ appDefaultDeviceHeaderColor: normalized });
    saveAppDefaultHeaderColor(normalized);
  },

  setDefaultDeviceHeaderColor: (color) => {
    set({ defaultDeviceHeaderColor: normalizeHeaderColor(color) });
    get().saveToLocalStorage();
  },

  // Same split as the header color: the app preference is an editor preference kept in
  // localStorage, the project override is document data. Neither touches existing tags —
  // the mode is stamped when a connection is stubbed (#377).
  setAppDefaultStubLabelMode: (mode) => {
    const normalized = normalizeStubLabelMode(mode) ?? DEFAULT_STUB_LABEL_MODE;
    set({ appDefaultStubLabelMode: normalized });
    saveAppDefaultStubLabelMode(normalized);
  },

  setDefaultStubLabelMode: (mode) => {
    set({ defaultStubLabelMode: normalizeStubLabelMode(mode) });
    get().saveToLocalStorage();
  },

  recomputeCableIds: () => {
    const state = get();
    const rows = computeCableSchedule(state.nodes, state.edges, state.cableNamingScheme);
    const map: Record<string, string> = {};
    for (const r of rows) {
      if (map[r.edgeId]) continue;                // patched edges emit N segment rows — first wins
      map[r.edgeId] = r.baseCableId ?? r.cableId; // persist/display the BASE id, never a suffixed segment id
    }
    // Mirror cable IDs to the partner stub-leg edge so both halves render the same
    // cable label. The schedule emits one row per logical connection (source-side leg);
    // the target-side leg shares the same cable ID via linkedConnectionId.
    const linkById = new Map<string, string>();
    const idsByLink = new Map<string, string[]>();
    for (const e of state.edges) {
      const link = e.data?.linkedConnectionId;
      if (!link) continue;
      linkById.set(e.id, link);
      const list = idsByLink.get(link) ?? [];
      list.push(e.id);
      idsByLink.set(link, list);
    }
    for (const e of state.edges) {
      if (map[e.id]) continue;
      const link = linkById.get(e.id);
      if (!link) continue;
      const partners = idsByLink.get(link) ?? [];
      for (const pid of partners) {
        if (map[pid]) { map[e.id] = map[pid]; break; }
      }
    }
    // Persist generated IDs onto the edges themselves. Cable IDs are PERMANENT once
    // assigned — users print labels and reference them in pull sheets — so they ride
    // the save file (edge.data.cableId) instead of being re-derived per session.
    // Only edges MISSING an ID are written (stored/user-set IDs are never touched),
    // so this is a no-op on every run after the first and can't loop the App effect
    // that calls it. Not undo-tracked: assignment is derived bookkeeping, not an edit.
    let persisted = false;
    const edges = state.edges.map((e) => {
      const id = map[e.id];
      if (!id || !e.data || e.data.cableId) return e;
      persisted = true;
      return { ...e, data: { ...e.data, cableId: id } };
    });
    if (persisted) {
      set({ cableIdMap: map, edges });
      get().saveToLocalStorage();
    } else {
      set({ cableIdMap: map });
    }
  },

  setPatchAssignEdge: (edgeId) => set({ patchAssignEdgeId: edgeId }),
  setPatchTracedEdge: (edgeId) => set({ patchTracedEdgeId: edgeId }),

  addEdgePatchHop: (edgeId, hop) => {
    const state = get();
    const edge = state.edges.find((e) => e.id === edgeId);
    if (!edge?.data) return false;
    const occ = getPanelOccupancy(state.nodes, state.edges);
    if (!isPortAvailable(occ, hop.panelNodeId, hop.portId)) return false;
    const panel = state.nodes.find((n) => n.id === hop.panelNodeId);
    if (panel?.type !== "device") return false;
    // Occupancy (the availability source of truth) only tracks patch-panel devices —
    // a passthrough port on any other device would never surface in views/schedules.
    if ((panel.data as DeviceData).deviceType !== "patch-panel") return false;
    const port = (panel.data as DeviceData).ports.find((p) => p.id === hop.portId);
    if (!port || port.direction !== "passthrough") return false;

    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      edges: state.edges.map((e) => {
        if (e.id !== edgeId) return e;
        const data = { ...e.data!, patchHops: [...(e.data!.patchHops ?? []), hop] };
        // Hop list changed → per-segment override indices are stale. Drop them.
        delete (data as Record<string, unknown>).patchSegments;
        return { ...e, data };
      }),
      undoSize: undoStack.length,
      redoSize: 0,
    });
    get().saveToLocalStorage();
    return true;
  },

  clearEdgePatchHops: (edgeId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      edges: state.edges.map((e) => {
        if (e.id !== edgeId || !e.data) return e;
        const data = { ...e.data };
        delete (data as Record<string, unknown>).patchHops;
        delete (data as Record<string, unknown>).patchSegments;
        return { ...e, data };
      }),
      undoSize: undoStack.length,
      redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removePatchHop: (panelNodeId, portId) => {
    const state = get();
    const hit = (h: PatchHop) => h.panelNodeId === panelNodeId && h.portId === portId;
    if (!state.edges.some((e) => e.data?.patchHops?.some(hit))) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      edges: state.edges.map((e) => {
        if (!e.data?.patchHops?.some(hit)) return e;
        const data = { ...e.data, patchHops: e.data.patchHops.filter((h) => !hit(h)) };
        if (data.patchHops.length === 0) delete (data as Record<string, unknown>).patchHops;
        // Hop list changed → per-segment override indices are stale. Drop them.
        delete (data as Record<string, unknown>).patchSegments;
        return { ...e, data };
      }),
      undoSize: undoStack.length,
      redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  setPatchSegmentOverride: (edgeId, segIndex, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      edges: state.edges.map((e) => {
        if (e.id !== edgeId || !e.data) return e;
        const segs = [...(e.data.patchSegments ?? [])];
        while (segs.length <= segIndex) segs.push({});
        const merged: PatchSegmentOverride = { ...segs[segIndex], ...patch };
        if (!merged.label?.trim()) delete merged.label;
        if (!merged.cableLength?.trim()) delete merged.cableLength;
        segs[segIndex] = merged;
        return { ...e, data: { ...e.data, patchSegments: segs } };
      }),
      undoSize: undoStack.length,
      redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addOffCanvasPanel: (template) => {
    // Reuse addDevice for port cloning / presets / numbering, then mark the node
    // off-canvas. Parked above the top-left of existing content so the minZoom
    // bounds aren't skewed far from the drawing.
    const before = get();
    let anchor = { x: 0, y: 0 };
    for (const n of before.nodes) {
      if (n.type !== "device") continue;
      anchor = { x: Math.min(anchor.x, n.position.x), y: Math.min(anchor.y, n.position.y) };
    }
    get().addDevice(template, { x: anchor.x, y: anchor.y - 400 });
    const after = get();
    const newNode = after.nodes[after.nodes.length - 1];
    set({
      nodes: after.nodes.map((n): SchematicNode =>
        n.id === newNode.id && n.type === "device"
          ? { ...n, hidden: true, data: { ...n.data, offCanvas: true } }
          : n,
      ),
    });
    get().saveToLocalStorage();
    return newNode.id;
  },

  setPanelOffCanvas: (nodeId, offCanvas) => {
    const state = get();
    const node = state.nodes.find((n) => n.id === nodeId);
    if (node?.type !== "device") return false;
    if (offCanvas) {
      // A physically wired panel must stay on canvas — its edges have nowhere to land.
      const wired = state.edges.some((e) => e.source === nodeId || e.target === nodeId);
      if (wired) return false;
    }
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n): SchematicNode =>
        n.id === nodeId && n.type === "device"
          ? { ...n, hidden: offCanvas, data: { ...n.data, offCanvas: offCanvas || undefined } }
          : n,
      ),
      undoSize: undoStack.length,
      redoSize: 0,
    });
    get().saveToLocalStorage();
    return true;
  },

  addPatchPanelPage: () => {
    const state = get();
    const existing = state.pages.find((p) => p.type === "patch-panel");
    if (existing) {
      set({ activePage: existing.id });
      return existing.id;
    }
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const page: PatchPanelViewPage = { id: "patchbay-1", label: "Patch Bay", type: "patch-panel" };
    set({ pages: [...state.pages, page], activePage: page.id, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return page.id;
  },

  removePatchPanelPage: (pageId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const pages = state.pages.filter((p) => p.id !== pageId);
    const activePage = state.activePage === pageId ? "schematic" : state.activePage;
    // The page is gone — its assign/trace state has nothing left to point at.
    set({ pages, activePage, patchAssignEdgeId: null, patchTracedEdgeId: null, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  renamePatchPanelPage: (pageId, label) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: state.pages.map((p) => (p.id === pageId ? { ...p, label } : p)),
      undoSize: undoStack.length,
      redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  exportCustomTemplates: () => {
    return structuredClone(get().customTemplates);
  },

  applyCentralLibrary: (entries) => {
    const r = mergeCentralLibrary(
      withStoredCustomTemplates(get().customTemplates),
      withStoredCustomTemplateOrder(get().customTemplateOrder),
      get().libraryMeta,
      entries,
    );
    const groupAssignments = { ...get().customTemplateGroupAssignments };
    for (const key of r.removedKeys) delete groupAssignments[key];
    set({ customTemplates: r.templates, customTemplateOrder: r.order, customTemplateGroupAssignments: groupAssignments, libraryMeta: r.meta });
    saveCustomTemplates(r.templates);
    saveCustomTemplateMeta({ groups: get().customTemplateGroups, order: r.order, groupAssignments });
    saveLibraryMeta(r.meta);
    return { added: r.added, updated: r.updated, removed: r.removed };
  },

  markCentral: ({ key, version, productId, productName }) => {
    const libraryMeta = { ...get().libraryMeta, [key]: { version, productId, productName } };
    // The version goes into the template too: the drift check (templateSync.ts) reads it there.
    const templates = withStoredCustomTemplates(get().customTemplates).map((t) =>
      templateKey(t) === key && t.version !== version ? { ...t, version } : t,
    );
    set({ libraryMeta, customTemplates: templates });
    saveLibraryMeta(libraryMeta);
    saveCustomTemplates(templates);
  },

  upsertCentralTemplate: (entry) => {
    const next = { ...entry.template, version: entry.version } as DeviceTemplate;
    const before = withStoredCustomTemplates(get().customTemplates);
    const exists = before.some((t) => templateKey(t) === entry.key);
    const templates = exists ? before.map((t) => (templateKey(t) === entry.key ? next : t)) : [...before, next];
    const beforeOrder = withStoredCustomTemplateOrder(get().customTemplateOrder);
    const order = beforeOrder.includes(entry.key) ? beforeOrder : [...beforeOrder, entry.key];
    const libraryMeta = { ...get().libraryMeta, [entry.key]: { version: entry.version, productId: entry.productId, productName: entry.productName } };
    set({ customTemplates: templates, customTemplateOrder: order, libraryMeta });
    saveCustomTemplates(templates);
    saveCustomTemplateMeta({ groups: get().customTemplateGroups, order, groupAssignments: get().customTemplateGroupAssignments });
    saveLibraryMeta(libraryMeta);
  },

  unmarkCentral: (key) => {
    if (!(key in get().libraryMeta)) return;
    const { [key]: _, ...libraryMeta } = get().libraryMeta;
    set({ libraryMeta });
    saveLibraryMeta(libraryMeta);
  },

  importCustomTemplates: (templates, customTypes) => {
    // An archive's own types join the library first, so its templates render right away.
    if (customTypes) importUserTypes(customTypes);
    migrateLegacyConnectorTypes(templates); // a template file exported before the switch to "schuko"
    const incoming = dropBundledDuplicates(templates);
    const skipped = templates.length - incoming.length;
    // Merge against what storage holds, not just this tab's copy — another tab may have
    // added templates since (#251).
    const { merged, addedKeys, added, updated } = mergeCustomTemplates(withStoredCustomTemplates(get().customTemplates), incoming);
    if (added === 0 && updated === 0) return { added: 0, updated: 0, skipped };

    const order = [...withStoredCustomTemplateOrder(get().customTemplateOrder), ...addedKeys];
    set({ customTemplates: merged, customTemplateOrder: order });
    saveCustomTemplates(merged);
    saveCustomTemplateMeta({ groups: get().customTemplateGroups, order, groupAssignments: get().customTemplateGroupAssignments });
    templateSink?.({ kind: "import", templates: incoming });

    return { added, updated, skipped };
  },

  setCloudSchematicId: (id) => { set({ cloudSchematicId: id }); get().saveToLocalStorage(); },
  setCloudSavedAt: (ts) => { set({ cloudSavedAt: ts }); get().saveToLocalStorage(); },
  setOdooDrawing: (ref) => { set({ odooDrawing: ref }); get().saveToLocalStorage(); },
  setFileHandle: (handle) => set({ fileHandle: handle }),

  adoptLocalFile: (handle) => {
    const name = handle.name.replace(/\.json$/i, "");
    set({
      fileHandle: handle,
      // Only rename when the filename yields a non-empty name (e.g. not ".json").
      ...(name ? { schematicName: name } : {}),
      // A local file is now the document of record — drop any cloud link so
      // Ctrl+S writes to the file rather than the previously-linked cloud copy.
      cloudSchematicId: null,
      cloudSavedAt: null,
      odooDrawing: null,
    });
    get().saveToLocalStorage();
  },

  setIsOnline: (online) => set({ isOnline: online }),

  // Toasts
  toasts: [],
  addToast: (message, type, durationMs) => {
    const id = crypto.randomUUID();
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }));
    const duration = durationMs ?? (type === "error" ? 8000 : 5000);
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, duration);
  },
  removeToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  // ── Rack builder actions ──────────────────────────────────────────

  setActivePage: (pageId) => {
    const state = get();
    // Assign/trace state is scoped to the Patch Bay page, so drop it on the way out.
    // This lives here rather than in a PatchPanelRenderer unmount cleanup because
    // StrictMode double-invokes effects (mount → cleanup → mount), and that cleanup
    // wiped an arm set moments earlier by "Patch via Panel..." on the schematic.
    const target = state.pages.find((p) => p.id === pageId);
    set(target?.type === "patch-panel"
      ? { activePage: pageId }
      : { activePage: pageId, patchAssignEdgeId: null, patchTracedEdgeId: null });
  },

  addRackPage: (label) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextRackPageId();
    const page: RackElevationPage = { id, label, type: "rack-elevation", racks: [], placements: [], accessories: [] };
    set({ pages: [...state.pages, page], activePage: id, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return id;
  },

  removeRackPage: (pageId) => {
    const state = get();
    if (state.pages.some((p) => p.id === pageId)) get().beforeBigAction("Delete page");
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const pages = state.pages.filter((p) => p.id !== pageId);
    const activePage = state.activePage === pageId ? "schematic" : state.activePage;
    set({ pages, activePage, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  renameRackPage: (pageId, label) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ pages: state.pages.map((p) => p.id === pageId ? { ...p, label } : p), undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  addRack: (pageId, rackData) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextRackId();
    const rack: RackData = { ...rackData, id };
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({ ...p, racks: [...p.racks, rack] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  removeRack: (pageId, rackId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    // Find the rack's linked room before removing, so we can clear the backpointer
    const srcPage = state.pages.find((p) => p.id === pageId && p.type === "rack-elevation") as RackElevationPage | undefined;
    const linkedRoomId = srcPage?.racks.find((r) => r.id === rackId)?.linkedRoomId;
    const updatedPages = mapElevationPage(state.pages, pageId, (p) => ({
      ...p,
      racks: p.racks.filter((r) => r.id !== rackId),
      placements: p.placements.filter((pl) => pl.rackId !== rackId),
      accessories: p.accessories.filter((a) => a.rackId !== rackId),
    }));
    set({ pages: updatedPages, undoSize: undoStack.length, redoSize: 0 });
    // Clear the backpointer on the linked room node
    if (linkedRoomId) {
      set({
        nodes: get().nodes.map((n) =>
          n.id === linkedRoomId && n.type === "room"
            ? { ...n, data: { ...n.data, linkedRackPageId: undefined, linkedRackId: undefined } }
            : n
        ),
      });
    }
    get().saveToLocalStorage();
  },

  updateRack: (pageId, rackId, patch) => {
    const state = get();
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({
        ...p,
        racks: p.racks.map((r) => r.id === rackId ? { ...r, ...patch } : r),
      })),
    });
    get().saveToLocalStorage();
  },

  addRackPlacement: (pageId, placementData) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextPlacementId();
    const placement: RackDevicePlacement = { ...placementData, id };
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({ ...p, placements: [...p.placements, placement] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  addPlacementSmart: (pageId, rackId, deviceNodeId, uPosition, face, preferredHalfRackSide, markShelfCreatedByBridge) => {
    const state = get();
    const page = state.pages.find((p) => p.id === pageId && p.type === "rack-elevation") as RackElevationPage | undefined;
    if (!page) return { ok: false, reason: "no-page" };
    const rack = page.racks.find((r) => r.id === rackId);
    if (!rack) return { ok: false, reason: "no-page" };
    const device = state.nodes.find((n) => n.id === deviceNodeId)?.data as DeviceData | undefined;
    if (!device) return { ok: false, reason: "no-device" };

    const form = inferRackForm(device);

    if (form === "oversize") {
      return { ok: false, reason: "oversize" };
    }

    if (form === "shelf-only") {
      // Atomic shelf + placement: one undo entry covers both.
      pushUndo({ nodes: state.nodes, edges: state.edges });
      const shelfId = nextAccessoryId();
      const placementId = nextPlacementId();
      const innerWMm = shelfInnerWidthMm();
      const shelf: RackAccessory = {
        id: shelfId,
        rackId,
        type: "shelf",
        uPosition,
        heightU: 1,
        face,
        // Bridge-created shelves are stamped with the placement they were made for, atomically
        // here (same set/pushUndo) so there is no window where the shelf persists unflagged.
        // Editor drag-drop passes no flag, so user-created shelves stay unmarked.
        bridgeCreatedForPlacementId: markShelfCreatedByBridge ? placementId : undefined,
      };
      const newW = device.widthMm ?? innerWMm;
      // Center on the shelf when there's room; otherwise pin to the left rail.
      const centeredX = Math.max(0, (innerWMm - newW) / 2);
      const placement: RackDevicePlacement = {
        id: placementId,
        rackId,
        deviceNodeId,
        uPosition,
        face,
        mountedOnShelfId: shelfId,
        shelfOffsetMm: { x: centeredX, y: 0 },
      };
      set({
        pages: mapElevationPage(state.pages, pageId, (p) => ({
          ...p,
          accessories: [...p.accessories, shelf],
          placements: [...p.placements, placement],
        })),
        undoSize: undoStack.length, redoSize: 0,
      });
      get().saveToLocalStorage();
      return { ok: true, placementId, shelfId };
    }

    if (form === "half") {
      // Honor cursor-side preference when free; otherwise flip to the other side.
      // Falls back to "left first" if no preference was supplied (legacy callers).
      const sideTaken = (side: "left" | "right") => page.placements.some((p) =>
        p.rackId === rackId && p.face === face && !p.mountedOnShelfId
        && p.halfRackSide === side
        && p.uPosition === uPosition
      );
      const preferred: "left" | "right" = preferredHalfRackSide ?? "left";
      const other: "left" | "right" = preferred === "left" ? "right" : "left";
      const halfRackSide: "left" | "right" = sideTaken(preferred) ? other : preferred;
      pushUndo({ nodes: state.nodes, edges: state.edges });
      const id = nextPlacementId();
      const placement: RackDevicePlacement = { id, rackId, deviceNodeId, uPosition, face, halfRackSide };
      set({
        pages: mapElevationPage(state.pages, pageId, (p) => ({ ...p, placements: [...p.placements, placement] })),
        undoSize: undoStack.length, redoSize: 0,
      });
      get().saveToLocalStorage();
      return { ok: true, placementId: id };
    }

    // full / unknown — direct placement, current behavior
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextPlacementId();
    const placement: RackDevicePlacement = { id, rackId, deviceNodeId, uPosition, face };
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({ ...p, placements: [...p.placements, placement] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return { ok: true, placementId: id };
  },

  removeRackPlacement: (pageId, placementId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({ ...p, placements: p.placements.filter((pl) => pl.id !== placementId) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  updateRackPlacement: (pageId, placementId, patch) => {
    const state = get();
    // A user editing/moving a shelf-mounted device adopts/detaches the shelves involved, so
    // drop bridge auto-cleanup provenance on BOTH: the shelf this placement was the bridge's
    // original occupant of (source detach), AND any shelf it is being (re)mounted onto via a
    // cross-shelf drag (destination adoption — the user just put a device on it). Same single
    // chokepoint + non-undoing caveat as updateRackAccessory.
    const destShelfId = patch.mountedOnShelfId;
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({
        ...p,
        placements: p.placements.map((pl) => pl.id === placementId ? { ...pl, ...patch } : pl),
        accessories: p.accessories.map((a) =>
          (a.bridgeCreatedForPlacementId === placementId || (destShelfId != null && a.id === destShelfId))
            ? { ...a, bridgeCreatedForPlacementId: undefined }
            : a),
      })),
    });
    get().saveToLocalStorage();
  },

  addRackAccessory: (pageId, accessoryData) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextAccessoryId();
    const accessory: RackAccessory = { ...accessoryData, id };
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({ ...p, accessories: [...p.accessories, accessory] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  removeRackAccessory: (pageId, accessoryId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({ ...p, accessories: p.accessories.filter((a) => a.id !== accessoryId) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  updateRackAccessory: (pageId, accessoryId, patch) => {
    const state = get();
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({
        ...p,
        // Any user edit (rename/resize/depth/move) marks the shelf as adopted, so the MCP
        // bridge will never auto-remove it. Clearing bridgeCreatedForPlacementId here is the
        // single chokepoint for that (all editor shelf-edit paths route through this action;
        // the bridge never calls it). NOTE: like the rest of updateRackAccessory this does not
        // pushUndo, so the provenance clear is not reverted by undo — acceptable because it
        // only ever loosens auto-cleanup (an un-adopted shelf can still be removed manually).
        accessories: p.accessories.map((a) => a.id === accessoryId ? { ...a, ...patch, bridgeCreatedForPlacementId: undefined } : a),
      })),
    });
    get().saveToLocalStorage();
  },

  removeRackAccessoryWithOccupants: (pageId, accessoryId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({
        ...p,
        accessories: p.accessories.filter((a) => a.id !== accessoryId),
        // Drop occupant placements — devices remain in the schematic, return to unracked pool
        placements: p.placements.filter((pl) => pl.mountedOnShelfId !== accessoryId),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addShelfMountedDevice: (pageId, shelfId, deviceNodeId) => {
    const state = get();
    const page = state.pages.find((p) => p.id === pageId && p.type === "rack-elevation") as RackElevationPage | undefined;
    if (!page) return null;
    const shelf = page.accessories.find((a) => a.id === shelfId);
    if (!shelf || shelf.type !== "shelf") return null;
    const newDevice = state.nodes.find((n) => n.id === deviceNodeId)?.data as DeviceData | undefined;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextPlacementId();

    // Auto-place: walk row by row from y=0 upward. On each row, push past occupants
    // whose y range intersects [rowY, rowY + newH]. If the device fits horizontally
    // there, drop it. Otherwise hop above the tallest occupant on that row and retry.
    // Lets users keep stacking small devices when the bottom row is full.
    const innerWidthMm = shelfInnerWidthMm();
    const newW = newDevice?.widthMm ?? innerWidthMm;
    const newH = newDevice?.heightMm ?? 44.45;
    const GAP = 4;
    const MAX_ROWS = 8;
    const occupants = page.placements.filter((pl) => pl.mountedOnShelfId === shelfId);
    let rowY = 0;
    let nextX = 0;
    for (let attempt = 0; attempt < MAX_ROWS; attempt++) {
      let attemptX = 0;
      let rowCeiling = rowY;
      for (const occ of occupants) {
        const dd = state.nodes.find((n) => n.id === occ.deviceNodeId)?.data as DeviceData | undefined;
        if (!dd) continue;
        const { wMm: ow, hMm: oh } = shelfFootprintMm(occ, dd);
        const ox = occ.shelfOffsetMm?.x ?? 0;
        const oy = occ.shelfOffsetMm?.y ?? 0;
        if (oy < rowY + newH && oy + oh > rowY) {
          attemptX = Math.max(attemptX, ox + ow + GAP);
          rowCeiling = Math.max(rowCeiling, oy + oh);
        }
      }
      if (attemptX + newW <= innerWidthMm + 0.5) {
        nextX = attemptX;
        break;
      }
      // Row full — hop above the tallest occupant and try again.
      rowY = rowCeiling + GAP;
    }
    const offset = { x: nextX, y: rowY };

    const placement: RackDevicePlacement = {
      id,
      rackId: shelf.rackId,
      deviceNodeId,
      uPosition: shelf.uPosition,
      face: shelf.face,
      mountedOnShelfId: shelfId,
      shelfOffsetMm: offset,
    };
    set({
      pages: mapElevationPage(state.pages, pageId, (p) => ({
        ...p,
        placements: [...p.placements, placement],
        // A user manually stacking a device onto this shelf adopts it — drop the bridge's
        // auto-cleanup provenance so the shelf is never auto-removed out from under them.
        accessories: p.accessories.map((a) => a.id === shelfId ? { ...a, bridgeCreatedForPlacementId: undefined } : a),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  isRackSlotAvailable: (pageId, rackId, uPosition, heightU, face, halfRackSide, excludePlacementId, excludeAccessoryId) => {
    const state = get();
    const page = state.pages.find((p) => p.id === pageId && p.type === "rack-elevation") as RackElevationPage | undefined;
    if (!page) return false;
    const rack = page.racks.find((r) => r.id === rackId);
    if (!rack) return false;

    // Check bounds
    if (uPosition < 1 || uPosition + heightU - 1 > rack.heightU) return false;

    // Check against existing placements on this rack and face
    for (const p of page.placements) {
      if (p.rackId !== rackId || p.face !== face) continue;
      if (excludePlacementId && p.id === excludePlacementId) continue;
      // Shelf-mounted devices are passengers — the shelf already claims its U slots
      if (p.mountedOnShelfId) continue;
      const device = state.nodes.find((n) => n.id === p.deviceNodeId);
      const deviceData = device?.data as DeviceData | undefined;
      const deviceHeightU = deviceData ? inferRackHeightU(deviceData) : 1;
      const pTop = p.uPosition + deviceHeightU - 1;
      const newTop = uPosition + heightU - 1;
      // Check U range overlap
      if (p.uPosition <= newTop && uPosition <= pTop) {
        // Ranges overlap — check width compatibility
        if (!p.halfRackSide || !halfRackSide) return false; // either is full-width → blocked
        if (p.halfRackSide === halfRackSide) return false;  // same side → blocked
        // Different sides of half-rack → OK
      }
    }

    // Check against accessories
    for (const a of page.accessories) {
      if (a.rackId !== rackId || a.face !== face) continue;
      if (excludeAccessoryId && a.id === excludeAccessoryId) continue;
      const aTop = a.uPosition + a.heightU - 1;
      const newTop = uPosition + heightU - 1;
      if (a.uPosition <= newTop && uPosition <= aTop) return false;
    }

    return true;
  },

  linkRoomToRack: (roomId, pageId, rackId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    // Find the room's current link so we can clear the old rack's backpointer
    const roomNode = state.nodes.find((n) => n.id === roomId && n.type === "room");
    const prevRackPageId = (roomNode?.data as { linkedRackPageId?: string }).linkedRackPageId;
    const prevRackId = (roomNode?.data as { linkedRackId?: string }).linkedRackId;
    // Find the target rack's current linked room so we can clear that room's link
    const targetPage = state.pages.find((p) => p.id === pageId && p.type === "rack-elevation") as RackElevationPage | undefined;
    const targetRack = targetPage?.racks.find((r) => r.id === rackId);
    const prevLinkedRoomId = targetRack?.linkedRoomId;

    const updatedPages = state.pages.map((p): SchematicPage => {
      if (p.type !== "rack-elevation") return p;
      if (p.id === pageId) {
        return { ...p, racks: p.racks.map((r) => r.id === rackId ? { ...r, linkedRoomId: roomId } : r) };
      }
      if (p.id === prevRackPageId) {
        return { ...p, racks: p.racks.map((r) => r.id === prevRackId ? { ...r, linkedRoomId: undefined } : r) };
      }
      return p;
    });

    const updatedNodes = state.nodes.map((n): SchematicNode => {
      // Set link on the target room
      if (n.id === roomId) return { ...n, data: { ...n.data, linkedRackPageId: pageId, linkedRackId: rackId } } as SchematicNode;
      // Clear link on the room that was previously linked to the target rack
      if (prevLinkedRoomId && n.id === prevLinkedRoomId) {
        return { ...n, data: { ...n.data, linkedRackPageId: undefined, linkedRackId: undefined } } as SchematicNode;
      }
      return n;
    });

    set({ pages: updatedPages, nodes: updatedNodes, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  unlinkRoom: (roomId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const roomNode = state.nodes.find((n) => n.id === roomId && n.type === "room");
    const prevRackPageId = (roomNode?.data as { linkedRackPageId?: string }).linkedRackPageId;
    const prevRackId = (roomNode?.data as { linkedRackId?: string }).linkedRackId;

    const updatedPages = prevRackPageId
      ? mapElevationPage(state.pages, prevRackPageId, (p) => ({
          ...p,
          racks: p.racks.map((r) => r.id === prevRackId ? { ...r, linkedRoomId: undefined } : r),
        }))
      : state.pages;

    const updatedNodes = state.nodes.map((n): SchematicNode =>
      n.id === roomId ? { ...n, data: { ...n.data, linkedRackPageId: undefined, linkedRackId: undefined } } as SchematicNode : n
    );

    set({ pages: updatedPages, nodes: updatedNodes, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  addPrintSheetPage: (label) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextPrintSheetId();
    const pageLabel = label ?? `Sheet ${state.pages.filter((p) => p.type === "print-sheet").length + 1}`;
    const page: PrintSheetPage = {
      id,
      label: pageLabel,
      type: "print-sheet",
      paperId: state.printPaperId ?? "letter",
      orientation: state.printOrientation ?? "landscape",
      viewports: [],
      showTitleBlock: true,
    };

    // H9: auto-fill with first rack if any exist
    const firstElevPage = state.pages.find((p): p is RackElevationPage => p.type === "rack-elevation" && p.racks.length > 0);
    if (firstElevPage) {
      const firstRack = firstElevPage.racks[0];
      const proposals = autoFillSheetForRack(page, firstRack, firstElevPage);
      for (const vp of proposals) {
        page.viewports.push({ ...vp, id: nextViewportId() });
      }
    }

    set({ pages: [...state.pages, page], activePage: id, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return id;
  },

  removePrintSheetPage: (pageId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const pages = state.pages.filter((p) => p.id !== pageId);
    const activePage = state.activePage === pageId ? "schematic" : state.activePage;
    set({ pages, activePage, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  renamePrintSheetPage: (pageId, label) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ pages: state.pages.map((p) => p.id === pageId ? { ...p, label } : p), undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  duplicateRackPage: (pageId) => {
    const state = get();
    const src = state.pages.find((p) => p.id === pageId && p.type === "rack-elevation") as RackElevationPage | undefined;
    if (!src) return "";
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const newPageId = nextRackPageId();
    // Remap rack IDs so placements + accessories reference the new copies
    const rackIdMap = new Map<string, string>();
    const newRacks: RackData[] = src.racks.map((r) => {
      const nid = nextRackId();
      rackIdMap.set(r.id, nid);
      // Don't copy room link — it's 1:1 and the original still owns it
      const { linkedRoomId: _dropped, ...rest } = r;
      return { ...rest, id: nid };
    });
    // Remap accessory IDs first so shelf-mounted placements can re-point at the copied shelf.
    const accessoryIdMap = new Map<string, string>();
    const newAccessories = src.accessories.map((a) => {
      const nid = nextAccessoryId();
      accessoryIdMap.set(a.id, nid);
      return {
        ...a,
        id: nid,
        rackId: rackIdMap.get(a.rackId) ?? a.rackId,
        // The provenance binding points at the source page's placement id, which doesn't exist
        // on the copy — drop it so a duplicated shelf is a plain (non-bridge) shelf.
        bridgeCreatedForPlacementId: undefined,
      };
    });
    const newPlacements = src.placements.map((pl) => ({
      ...pl,
      id: nextPlacementId(),
      rackId: rackIdMap.get(pl.rackId) ?? pl.rackId,
      // Re-point shelf-mounted devices at the COPIED shelf; otherwise they'd reference the
      // source page's shelf id and the renderers would drop them from the duplicated rack.
      mountedOnShelfId: pl.mountedOnShelfId ? accessoryIdMap.get(pl.mountedOnShelfId) ?? pl.mountedOnShelfId : pl.mountedOnShelfId,
    }));
    const newPage: RackElevationPage = {
      id: newPageId,
      label: `${src.label} (copy)`,
      type: "rack-elevation",
      racks: newRacks,
      placements: newPlacements,
      accessories: newAccessories,
    };
    // Insert immediately after the source
    const idx = state.pages.findIndex((p) => p.id === pageId);
    const pages = [...state.pages.slice(0, idx + 1), newPage, ...state.pages.slice(idx + 1)];
    set({ pages, activePage: newPageId, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return newPageId;
  },

  duplicatePrintSheetPage: (pageId) => {
    const state = get();
    const src = state.pages.find((p) => p.id === pageId && p.type === "print-sheet") as PrintSheetPage | undefined;
    if (!src) return "";
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const newPageId = nextPrintSheetId();
    const newPage: PrintSheetPage = {
      ...src,
      id: newPageId,
      label: `${src.label} (copy)`,
      viewports: src.viewports.map((vp) => ({ ...vp, id: nextViewportId() })),
    };
    const idx = state.pages.findIndex((p) => p.id === pageId);
    const pages = [...state.pages.slice(0, idx + 1), newPage, ...state.pages.slice(idx + 1)];
    set({ pages, activePage: newPageId, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return newPageId;
  },

  // ── FACE: Verteiler pages (SPEC-verteilerplan.md) ───────────────────

  addVerteilerPage: (label, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextVerteilerPageId();
    const page = { ...createVerteilerPage(id, label ?? `Verteiler ${state.pages.filter((p) => p.type === "verteiler").length + 1}`), ...patch };
    set({ pages: [...state.pages, page], activePage: id, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return id;
  },

  updateVerteilerPage: (pageId, patch) => {
    applyVerteiler(get, set, pageId, (p) => ({ ...p, ...patch }));
  },

  editVerteiler: (pageId, fn) => {
    applyVerteiler(get, set, pageId, fn);
  },

  removeVerteilerPage: (pageId) => {
    const state = get();
    if (!state.pages.some((p) => p.id === pageId && p.type === "verteiler")) return;
    get().beforeBigAction("Delete page");
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const activePage = state.activePage === pageId ? "schematic" : state.activePage;
    set({ pages: state.pages.filter((p) => p.id !== pageId), activePage, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  renameVerteilerPage: (pageId, label) => {
    applyVerteiler(get, set, pageId, (p) => ({ ...p, label }));
  },

  duplicateVerteilerPage: (pageId) => {
    const state = get();
    const src = state.pages.find((p): p is VerteilerPage => p.id === pageId && p.type === "verteiler");
    if (!src) return "";
    pushUndo({ nodes: state.nodes, edges: state.edges });
    // Ids inside a Verteiler are per page, so the copy keeps them as they are.
    const copy: VerteilerPage = { ...structuredClone(src), id: nextVerteilerPageId(), label: `${src.label} (Kopie)` };
    set({ pages: [...state.pages, copy], activePage: copy.id, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return copy.id;
  },

  addVerteilerElemente: (pageId, parentId, neu, index) => {
    let ids: string[] = [];
    applyVerteiler(get, set, pageId, (p) => {
      const r = elementeHinzufuegen(p, parentId, neu, index);
      ids = r.ids;
      return r.page;
    });
    return ids;
  },

  updateVerteilerElement: (pageId, elementId, patch) => {
    applyVerteiler(get, set, pageId, (p) => elementAendern(p, elementId, patch));
  },

  moveVerteilerElement: (pageId, elementId, parentId, index) => {
    applyVerteiler(get, set, pageId, (p) => elementVerschieben(p, elementId, parentId, index));
  },

  removeVerteilerElement: (pageId, elementId) => {
    applyVerteiler(get, set, pageId, (p) => elementEntfernen(p, elementId));
  },

  duplicateVerteilerElement: (pageId, elementId, mitDahinter) => {
    let ids: string[] = [];
    applyVerteiler(get, set, pageId, (p) => {
      const r = elementDuplizieren(p, elementId, mitDahinter);
      ids = r.ids;
      return r.page;
    });
    return ids;
  },

  setVerteilerLayout: (pageId, patch) => {
    applyVerteiler(get, set, pageId, (p) => layoutBereinigen({ ...p, layout: { ...p.layout, ...patch } }));
  },

  addVerteilerNotiz: (pageId, notiz) => {
    let id = "";
    applyVerteiler(get, set, pageId, (p) => {
      const r = notizHinzufuegen(p, notiz);
      id = r.id;
      return r.page;
    });
    return id;
  },

  updateVerteilerNotiz: (pageId, notizId, patch) => {
    applyVerteiler(get, set, pageId, (p) => ({ ...p, notizen: p.notizen.map((n) => (n.id === notizId ? { ...n, ...patch } : n)) }));
  },

  removeVerteilerNotiz: (pageId, notizId) => {
    applyVerteiler(get, set, pageId, (p) => ({ ...p, notizen: p.notizen.filter((n) => n.id !== notizId) }));
  },

  festschreibenVerteilerKennzeichen: (pageId) => {
    applyVerteiler(get, set, pageId, kennzeichenFestschreiben);
  },

  // ── Floorplan pages ───────────────────────────────────────────────

  addFloorplanPage: (label, kind) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanPageId();
    const pageLabel = label ?? `Floorplan ${state.pages.filter((p) => p.type === "floorplan").length + 1}`;
    // Plans are drawn on large sheets; A1 landscape matches the reference drawings and
    // is what the title block was laid out for.
    const base = {
      paperId: "iso-a1",
      orientation: "landscape" as const,
    };
    const page: FloorplanPage = {
      id,
      label: pageLabel,
      type: "floorplan",
      ...base,
      scaleDenominator: DEFAULT_FLOORPLAN_SCALE,
      groups: [],
      symbols: [],
      legend: createDefaultLegend(base),
      drawingBlock: createDefaultDrawingBlock(base),
      notes: [],
      masks: [],
      coverages: [],
      walls: [],
      // The movable drawing block carries the title-block data; the fixed corner block
      // would only duplicate it.
      showTitleBlock: false,
      symbolSizeMm: DEFAULT_FLOORPLAN_SYMBOL_SIZE_MM,
      labelSizeMm: DEFAULT_FLOORPLAN_LABEL_SIZE_MM,
    };
    set({ pages: [...state.pages, page], activePage: id, undoSize: undoStack.length, redoSize: 0 });
    if (kind && kind !== "generic") get().applyFloorplanPreset(id, kind);
    get().saveToLocalStorage();
    return id;
  },

  applyFloorplanPreset: (pageId, kind) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) =>
        applyKindPreset({ ...p, labelTemplate: undefined }, kind, { drawingBlock: true, switchHeatmapOn: true })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  renumberFloorplanLine: (pageId, lineNo) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        symbols: renumberLine(p.symbols, lineNo, effectiveLabelTemplate(p), (gid) => p.groups.find((g) => g.id === gid)?.label),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  syncFloorplanLines: (pageId) => {
    const state = get();
    const page = state.pages.find((p): p is FloorplanPage => p.type === "floorplan" && p.id === pageId);
    if (!page) return { addedLineNos: [], relabeledCount: 0 };
    const result = syncLinesFromSchematic(page, state.nodes, state.edges, loadSpecLookup(state));
    if (result.addedLineNos.length === 0 && result.relabeledCount === 0 && (page.lines ?? []).length === result.lines.length) {
      return { addedLineNos: [], relabeledCount: 0 };
    }
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, lines: result.lines, symbols: result.symbols })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return { addedLineNos: result.addedLineNos, relabeledCount: result.relabeledCount };
  },

  updateFloorplanLine: (pageId, lineNo, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const key = lineNo.trim();
    const { newLineNo, ...rest } = patch;
    const renamed = newLineNo !== undefined && newLineNo.trim() !== "" && newLineNo.trim() !== key ? newLineNo.trim() : undefined;
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        // The registry lists every line, implied ones included, once any of them is edited.
        const lines = planLines(p).map((l) => {
          if (l.lineNo !== key) return l;
          const merged: FloorplanLine = { ...l, ...rest, lineNo: renamed ?? key };
          // An explicit undefined in the patch clears the field (e.g. unwiring a channel).
          for (const k of Object.keys(rest) as (keyof typeof rest)[]) if (rest[k] === undefined) delete merged[k];
          return merged;
        });
        lines.sort((a, b) => compareLineNo(a.lineNo, b.lineNo));
        let symbols = p.symbols;
        if (renamed) {
          const template = effectiveLabelTemplate(p);
          symbols = p.symbols.map((s) => (s.lineNo?.trim() === key
            ? { ...s, lineNo: renamed, label: formatSymbolLabel(template, { line: renamed, n: s.seq, group: p.groups.find((g) => g.id === s.groupId)?.label }) }
            : s));
        }
        return { ...p, lines, symbols };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    // Wired to a channel, mode, tap and bridging are the amplifier's: what the patch said
    // about them — and what the line carried before it was wired — moves there.
    const after = get();
    const line = after.pages.find((p): p is FloorplanPage => p.type === "floorplan" && p.id === pageId)?.lines?.find((l) => l.lineNo === (renamed ?? key));
    if (line?.ampNodeId && line.ampPortId) {
      const said: Partial<AmpChannelSetting> = {};
      for (const k of ["mode", "tapW", "bridged"] as const) if (k in rest) (said as Record<string, unknown>)[k] = rest[k];
      const lifted = liftLineSettings(after.pages, after.nodes);
      let nodes = lifted.nodes;
      if (Object.keys(said).length > 0) nodes = withAmpChannel(nodes, line.ampNodeId, line.ampPortId, said);
      if (lifted.pages !== after.pages || nodes !== after.nodes) set({ pages: lifted.pages, nodes });
    }
    get().saveToLocalStorage();
  },

  setAmpChannel: (nodeId, portId, patch) => {
    const state = get();
    const nodes = withAmpChannel(state.nodes, nodeId, portId, patch);
    if (nodes === state.nodes) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    // A line that still carries its own copy must not speak over the amplifier.
    const lifted = liftLineSettings(state.pages, nodes);
    set({ nodes: withAmpChannel(lifted.nodes, nodeId, portId, patch), pages: lifted.pages, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  removeFloorplanLine: (pageId, lineNo) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const key = lineNo.trim();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, lines: (p.lines ?? []).filter((l) => l.lineNo.trim() !== key) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  newStromkreisForSymbols: (planId, symbolIds, verteilerId, parentId, vorlage, ziel) => {
    const state = get();
    const verteiler = state.pages.find((p): p is VerteilerPage => p.id === verteilerId && p.type === "verteiler");
    const homeId = symbolHomePageId(planId, state.pages);
    if (!verteiler) return "";
    // Runs first: when the place cannot feed the breaker it throws and nothing changes.
    const r = stromkreisAusAuswahl(verteiler, parentId, vorlage, ziel);
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const ids = new Set(symbolIds);
    const stromkreis = { pageId: verteilerId, abgangId: r.abgangId };
    set({
      pages: mapFloorplanPage(state.pages.map((p) => (p.id === verteilerId ? r.page : p)), homeId, (p) => ({
        ...p,
        symbols: p.symbols.map((sym) => (ids.has(sym.id) ? { ...sym, stromkreis } : sym)),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return r.abgangId;
  },

  stromkreisFokus: null,
  setStromkreisFokus: (ref) => set({ stromkreisFokus: ref }),
  kabelFokus: null,
  setKabelFokus: (fokus) => set({ kabelFokus: fokus }),

  updateFloorplanSymbols: (pageId, symbolIds, patch) => {
    const state = get();
    // From a Simulationsplan: to the floorplan's loudspeakers — place, aim and mounting.
    const homeId = symbolHomePageId(pageId, state.pages);
    const change = homeId === pageId ? patch : simulationSymbolPatch(patch);
    if (Object.keys(change).length === 0) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const ids = new Set(symbolIds);
    set({
      pages: mapFloorplanPage(state.pages, homeId, (p) => ({
        ...p,
        symbols: p.symbols.map((sym) => ids.has(sym.id) ? { ...sym, ...change } : sym),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  patchFloorplanSymbols: (pageId, given) => {
    const state = get();
    // From a Simulationsplan: to the floorplan's loudspeakers — place, aim and mounting.
    const homeId = symbolHomePageId(pageId, state.pages);
    const patches: typeof given = {};
    for (const [id, patch] of Object.entries(given)) {
      const change = homeId === pageId ? patch : simulationSymbolPatch(patch);
      if (Object.keys(change).length > 0) patches[id] = change;
    }
    if (Object.keys(patches).length === 0) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, homeId, (p) => ({
        ...p,
        symbols: p.symbols.map((sym) => patches[sym.id] ? { ...sym, ...patches[sym.id] } : sym),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanPage: (pageId) => {
    const state = get();
    if (state.pages.some((p) => p.id === pageId)) get().beforeBigAction("Delete page");
    pushUndo({ nodes: state.nodes, edges: state.edges });
    // A floorplan takes its Simulationspläne with it: without the building they read from,
    // they are empty sheets.
    const gone = new Set([pageId, ...simulationPagesOf(pageId, state.pages).map((p) => p.id)]);
    const pages = state.pages.filter((p) => !gone.has(p.id));
    const activePage = gone.has(state.activePage) ? "schematic" : state.activePage;
    set({ pages, activePage, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  renameFloorplanPage: (pageId, label) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ pages: state.pages.map((p) => p.id === pageId ? { ...p, label } : p), undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  duplicateFloorplanPage: (pageId) => {
    const state = get();
    const src = state.pages.find((p) => p.id === pageId && p.type === "floorplan") as FloorplanPage | undefined;
    if (!src) return "";
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const newPageId = nextFloorplanPageId();
    // Remap group ids so the copy's symbols point at the copy's legend rows.
    const groupIdMap = new Map<string, string>();
    const groups = src.groups.map((g) => {
      const nid = nextFloorplanGroupId();
      groupIdMap.set(g.id, nid);
      return { ...g, id: nid };
    });
    // Coverage areas anchor to symbols, so the copy's areas have to follow the copy's
    // symbols — otherwise every camera cone on the duplicate would still be aimed by the
    // original page's camera.
    const symbolIdMap = new Map<string, string>();
    const symbols = src.symbols.map((sym) => {
      const nid = nextFloorplanSymbolId();
      symbolIdMap.set(sym.id, nid);
      return { ...sym, id: nid, groupId: groupIdMap.get(sym.groupId) ?? sym.groupId };
    });
    const newPage: FloorplanPage = {
      ...src,
      id: newPageId,
      label: `${src.label} (copy)`,
      groups,
      symbols,
      walls: (src.walls ?? []).map((w) => ({ ...w, id: nextFloorplanWallId(), pointsMm: w.pointsMm.map((pt) => ({ ...pt })) })),
      ...(src.structures
        ? { structures: src.structures.map((s) => ({ ...s, id: nextFloorplanStructureId(), pointsMm: s.pointsMm.map((pt) => ({ ...pt })), groupId: s.groupId ? groupIdMap.get(s.groupId) ?? s.groupId : undefined })) }
        : {}),
      // Cables follow the copy's symbols but lose their reference: the same Abgang drawn on
      // two plans would count its metres twice.
      ...(src.cables
        ? {
            cables: src.cables.map((c) => {
              const ende = (e: FloorplanCable["von"]) => (e?.art === "symbol" ? { ...e, symbolId: symbolIdMap.get(e.symbolId) ?? e.symbolId } : e ? { ...e } : undefined);
              const { bezug: _bezug, ...rest } = c;
              return { ...rest, id: nextFloorplanCableId(), punkteMm: c.punkteMm.map((pt) => ({ ...pt })), von: ende(c.von), nach: ende(c.nach) };
            }),
          }
        : {}),
      ...(src.trassen
        ? { trassen: src.trassen.map((tr) => ({ ...tr, id: nextFloorplanTrasseId(), punkteMm: tr.punkteMm.map((pt) => ({ ...pt })) })) }
        : {}),
      ...(src.dimensions
        ? { dimensions: src.dimensions.map((d) => ({ id: nextFloorplanDimensionId(), fromMm: { ...d.fromMm }, toMm: { ...d.toMm } })) }
        : {}),
      coverages: (src.coverages ?? []).map((c) => ({
        ...c,
        id: nextFloorplanCoverageId(),
        symbolId: c.symbolId ? symbolIdMap.get(c.symbolId) ?? c.symbolId : undefined,
        groupId: c.groupId ? groupIdMap.get(c.groupId) ?? c.groupId : undefined,
      })),
      projections: (src.projections ?? []).map((pr) => ({
        ...pr,
        id: nextFloorplanProjectionId(),
        symbolId: symbolIdMap.get(pr.symbolId) ?? pr.symbolId,
        groupId: pr.groupId ? groupIdMap.get(pr.groupId) ?? pr.groupId : undefined,
        screenCenterMm: { ...pr.screenCenterMm },
      })),
      legend: { ...src.legend, notes: [...(src.legend.notes ?? [])] },
      drawingBlock: {
        ...src.drawingBlock,
        fields: src.drawingBlock.fields.map((f) => ({ ...f })),
        revisions: src.drawingBlock.revisions.map((r) => ({ ...r })),
        revisionHeaders: [...src.drawingBlock.revisionHeaders] as FloorplanDrawingBlock["revisionHeaders"],
      },
      notes: src.notes.map((n) => ({ ...n, id: nextFloorplanNoteId() })),
      masks: src.masks.map((m) => ({ ...m, id: nextFloorplanMaskId() })),
      underlay: src.underlay ? { ...src.underlay } : undefined,
    };
    const idx = state.pages.findIndex((p) => p.id === pageId);
    const pages = [...state.pages.slice(0, idx + 1), newPage, ...state.pages.slice(idx + 1)];
    set({ pages, activePage: newPageId, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return newPageId;
  },

  setFloorplanPaper: (pageId, paperId, orientation, customWidthIn, customHeightIn) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        paperId,
        orientation,
        customWidthIn: paperId === "custom" ? customWidthIn : undefined,
        customHeightIn: paperId === "custom" ? customHeightIn : undefined,
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  setFloorplanScale: (pageId, scaleDenominator) => {
    const state = get();
    if (!(scaleDenominator > 0)) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        if (!p.underlay) return { ...p, scaleDenominator };
        // An architect's PDF at the size it was plotted at stays as it is: the scale says
        // what the plan is drawn at, it does not ask for a smaller drawing. What is placed
        // on it is in paper mm and keeps its spot; what is measured in metres follows.
        if (underlayAtPlottedSize(p.underlay, sheetSizeMm(p))) {
          return { ...p, scaleDenominator, underlay: { ...p.underlay, mmPerPx: underlayMmPerPx(p.underlay, scaleDenominator) } };
        }
        // A plan drawn at 1:50 covers half the paper at 1:100 — resize the underlay so
        // the building keeps its real-world size, and carry the calibration along.
        const fitted = rescaleUnderlayForScale(p.underlay, p.scaleDenominator, scaleDenominator);
        const underlay: FloorplanUnderlay = { ...p.underlay, ...fitted };
        return { ...p, scaleDenominator, underlay: { ...underlay, mmPerPx: underlayMmPerPx(underlay, scaleDenominator) } };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  updateFloorplanPage: (pageId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, ...patch })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  setFloorplanUnderlay: (pageId, underlay) => {
    const state = get();
    // Replacing or removing a plan underlay is a big step; adjusting the one there is not.
    const before = state.pages.find((p): p is FloorplanPage => p.id === pageId && p.type === "floorplan")?.underlay;
    if (before && !underlay) get().beforeBigAction("Remove plan underlay");
    else if (before && underlay && underlay.src !== before.src) get().beforeBigAction("Replace plan underlay");
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        underlay: underlay ? { ...underlay, mmPerPx: underlayMmPerPx(underlay, p.scaleDenominator) } : undefined,
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  updateFloorplanUnderlay: (pageId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        if (!p.underlay) return p;
        const underlay: FloorplanUnderlay = { ...p.underlay, ...patch };
        return { ...p, underlay: { ...underlay, mmPerPx: underlayMmPerPx(underlay, p.scaleDenominator) } };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  calibrateFloorplan: (pageId, pickA, pickB, realDistanceMm) => {
    const state = get();
    const page = state.pages.find((p) => p.id === pageId && p.type === "floorplan") as FloorplanPage | undefined;
    if (!page?.underlay) return false;

    // A locked plan stays where it is — that is what the lock is for. The measurement is
    // then resolved the other way round: the drawing keeps its place and size and the
    // page's scale gives way. Positions on the sheet are paper mm throughout (symbols,
    // walls, the middle of a projection), so they stay on their spot of the drawing, while
    // what is measured in metres (a camera's reach, a picture's width) comes out true.
    if (page.underlay.locked) {
      const scaleDenominator = calibratedScale(pickA, pickB, realDistanceMm);
      if (!scaleDenominator) return false;
      pushUndo({ nodes: state.nodes, edges: state.edges });
      set({
        pages: mapFloorplanPage(state.pages, pageId, (p) => p.underlay ? ({
          ...p,
          scaleDenominator,
          underlay: { ...p.underlay, mmPerPx: underlayMmPerPx(p.underlay, scaleDenominator) },
        }) : p),
        undoSize: undoStack.length, redoSize: 0,
      });
      get().saveToLocalStorage();
      return true;
    }

    const result = computeCalibration(page.underlay, pickA, pickB, realDistanceMm, page.scaleDenominator);
    if (!result) return false;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => p.underlay ? ({
        ...p,
        underlay: { ...p.underlay, positionMm: result.positionMm, sizeMm: result.sizeMm, mmPerPx: result.mmPerPx },
      }) : p),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return true;
  },

  addFloorplanGroup: (pageId, group) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanGroupId();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        const newGroup: FloorplanSymbolGroup = {
          id,
          label: group?.label ?? `Group ${p.groups.length + 1}`,
          color: group?.color ?? FLOORPLAN_GROUP_COLORS[p.groups.length % FLOORPLAN_GROUP_COLORS.length],
          shape: group?.shape ?? "circle",
          ...group,
        };
        // Something electrical is drawn with its standard symbol from the start.
        if (!newGroup.symbolLibraryId && !newGroup.symbolImageSrc) {
          const symbol = elektroSymbolFuerName(newGroup.label);
          if (symbol) newGroup.symbolLibraryId = symbol;
        }
        return { ...p, groups: [...p.groups, newGroup] };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanGroup: (pageId, groupId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        groups: p.groups.map((g) => {
          if (g.id !== groupId) return g;
          const next = { ...g, ...patch };
          // Renamed to something electrical and still a bare shape: it takes the standard symbol.
          if (patch.label !== undefined && !("symbolLibraryId" in patch) && !next.symbolLibraryId && !next.symbolImageSrc) {
            const symbol = elektroSymbolFuerName(next.label);
            if (symbol) next.symbolLibraryId = symbol;
          }
          return next;
        }),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanGroup: (pageId, groupId, reassignToGroupId) => {
    const state = get();
    // Only when the group takes its symbols with it.
    const page = state.pages.find((p): p is FloorplanPage => p.id === pageId && p.type === "floorplan");
    if (!reassignToGroupId && page?.symbols.some((sym) => sym.groupId === groupId)) get().beforeBigAction("Delete symbol group");
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        groups: p.groups.filter((g) => g.id !== groupId),
        symbols: reassignToGroupId
          ? p.symbols.map((sym) => sym.groupId === groupId ? { ...sym, groupId: reassignToGroupId } : sym)
          : p.symbols.filter((sym) => sym.groupId !== groupId),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanSymbol: (pageId, symbol) => {
    const state = get();
    // A Simulationsplan has no symbols of its own; loudspeakers are placed on its floorplan.
    if (isSimulationPage(state.pages.find((p) => p.id === pageId))) return "";
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanSymbolId();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        const group = p.groups.find((g) => g.id === symbol.groupId);
        const numbersPerLine = group?.numbering === "line";
        // In a group that numbers per line (the speakers) a device that hangs on an amplifier
        // channel lands on that channel's line automatically — creating the line when the
        // channel has none yet.
        let lineNo = symbol.lineNo;
        let lines = p.lines;
        if (lineNo === undefined && numbersPerLine && symbol.deviceNodeId) {
          const hit = lineForDevice(p, symbol.deviceNodeId, state.nodes, state.edges, loadSpecLookup(state));
          if (hit) {
            lineNo = hit.lineNo;
            if (hit.newLine) lines = [...planLines(p), hit.newLine].sort((a, b) => compareLineNo(a.lineNo, b.lineNo));
          }
        }
        // Structured numbering (line.speaker) for groups that number per line, or whenever a
        // line is given; otherwise the classic "continue the group's last number".
        const structured = lineNo !== undefined || numbersPerLine;
        let seq = symbol.seq;
        let label = symbol.label;
        if (structured) {
          seq = seq ?? nextSeqInLine(p.symbols, lineNo);
          const deviceLabel = symbol.deviceNodeId ? (state.nodes.find((n) => n.id === symbol.deviceNodeId)?.data as DeviceData | undefined)?.label : undefined;
          label = label ?? formatSymbolLabel(effectiveLabelTemplate(p), { line: lineNo, n: seq, group: group?.label, device: deviceLabel });
        } else {
          label = label ?? nextSymbolLabel(p.symbols.filter((sym) => sym.groupId === symbol.groupId).map((sym) => sym.label), group?.labelPrefix);
        }
        // A new symbol starts turned the way its group is set up (a row of projectors all
        // facing the same wall), unless the caller already said which way this one faces.
        const rotationDeg = symbol.rotationDeg ?? group?.rotationDeg;
        // The first access point on a plan whose heatmap was never touched switches it on,
        // once: placing an AP is asking what it covers. Off stays off after that.
        const device = symbol.deviceNodeId ? state.nodes.find((n) => n.id === symbol.deviceNodeId)?.data as DeviceData | undefined : undefined;
        const radio = device?.templateId ? getTemplateById(device.templateId, state.customTemplates)?.wifi : undefined;
        const heatmap = p.heatmap === undefined && radio ? { ...DEFAULT_HEATMAP, visible: true } : p.heatmap;
        return { ...p, lines, heatmap, symbols: [...p.symbols, { ...symbol, id, lineNo, seq, label, rotationDeg }] };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanSymbol: (pageId, symbolId, patch) => {
    const state = get();
    // On a Simulationsplan the loudspeakers are the floorplan's: the change goes there —
    // where it stands, which way it points, how it is mounted, and nothing else.
    const homeId = symbolHomePageId(pageId, state.pages);
    const change = homeId === pageId ? patch : simulationSymbolPatch(patch);
    if (Object.keys(change).length === 0) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, homeId, (p) => ({
        ...p,
        symbols: p.symbols.map((sym) => sym.id === symbolId ? { ...sym, ...change } : sym),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanSymbol: (pageId, symbolId) => {
    const state = get();
    if (isSimulationPage(state.pages.find((p) => p.id === pageId))) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      // An area anchored to the symbol documented *that* device's reach, so it goes with
      // it rather than being left floating over the plan. Undo brings both back.
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        symbols: p.symbols.filter((sym) => sym.id !== symbolId),
        coverages: (p.coverages ?? []).filter((c) => c.symbolId !== symbolId),
        ...(p.projections ? { projections: p.projections.filter((pr) => pr.symbolId !== symbolId) } : {}),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  renumberFloorplanGroup: (pageId, groupId, startLabel) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        const renumbered = new Map(
          renumberGroup(p.symbols.filter((sym) => sym.groupId === groupId), startLabel).map((sym) => [sym.id, sym.label]),
        );
        return { ...p, symbols: p.symbols.map((sym) => renumbered.has(sym.id) ? { ...sym, label: renumbered.get(sym.id)! } : sym) };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  updateFloorplanLegend: (pageId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, legend: { ...p.legend, ...patch } })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  updateFloorplanDrawingBlock: (pageId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, drawingBlock: { ...p.drawingBlock, ...patch } })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanNote: (pageId, note) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanNoteId();
    const full: FloorplanNote = {
      id,
      positionMm: note.positionMm,
      widthMm: note.widthMm ?? DEFAULT_FLOORPLAN_NOTE_WIDTH_MM,
      text: note.text ?? "Note",
      fontSizeMm: note.fontSizeMm ?? DEFAULT_FLOORPLAN_NOTE_FONT_MM,
      color: note.color,
      boxed: note.boxed,
    };
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, notes: [...p.notes, full] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanNote: (pageId, noteId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        notes: p.notes.map((n) => n.id === noteId ? { ...n, ...patch } : n),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanNote: (pageId, noteId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, notes: p.notes.filter((n) => n.id !== noteId) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanMask: (pageId, mask) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanMaskId();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, masks: [...p.masks, { ...mask, id }] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanMask: (pageId, maskId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, masks: p.masks.map((m) => m.id === maskId ? { ...m, ...patch } : m) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanMask: (pageId, maskId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, masks: p.masks.filter((m) => m.id !== maskId) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanCoverage: (pageId, coverage) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanCoverageId();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, coverages: [...(p.coverages ?? []), { ...coverage, id }] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanCoverage: (pageId, coverageId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        coverages: (p.coverages ?? []).map((c) => c.id === coverageId ? { ...c, ...patch } : c),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanCoverage: (pageId, coverageId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, coverages: (p.coverages ?? []).filter((c) => c.id !== coverageId) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanProjection: (pageId, projection, symbolRotationDeg) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanProjectionId();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        // One projector throws one picture: a second projection on the same symbol
        // replaces the first.
        projections: [...(p.projections ?? []).filter((pr) => pr.symbolId !== projection.symbolId), { ...projection, id }],
        symbols: symbolRotationDeg === undefined
          ? p.symbols
          : p.symbols.map((sym) => sym.id === projection.symbolId ? { ...sym, rotationDeg: symbolRotationDeg } : sym),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanProjection: (pageId, projectionId, patch, options) => {
    const state = get();
    if (!options?.continuing) pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        const current = (p.projections ?? []).find((pr) => pr.id === projectionId);
        if (!current) return p;
        const moveSymbol = options?.symbolPositionMm !== undefined || options?.symbolRotationDeg !== undefined;
        return {
          ...p,
          projections: (p.projections ?? []).map((pr) => pr.id === projectionId ? { ...pr, ...patch } : pr),
          symbols: !moveSymbol ? p.symbols : p.symbols.map((sym) => sym.id !== current.symbolId ? sym : {
            ...sym,
            ...(options?.symbolPositionMm ? { positionMm: options.symbolPositionMm } : {}),
            ...(options?.symbolRotationDeg !== undefined ? { rotationDeg: options.symbolRotationDeg } : {}),
          }),
        };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanProjection: (pageId, projectionId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, projections: (p.projections ?? []).filter((pr) => pr.id !== projectionId) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanWall: (pageId, wall) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanWallId();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, walls: [...(p.walls ?? []), { ...wall, id }] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  addFloorplanWalls: (pageId, walls) => {
    if (walls.length === 0) return [];
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const ids = walls.map(() => nextFloorplanWallId());
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        walls: [...(p.walls ?? []), ...walls.map((w, i) => ({ ...w, id: ids[i] }))],
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return ids;
  },

  updateFloorplanWall: (pageId, wallId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        walls: (p.walls ?? []).map((w) => w.id === wallId ? { ...w, ...patch } : w),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanWall: (pageId, wallId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, walls: (p.walls ?? []).filter((w) => w.id !== wallId) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanCable: (pageId, item) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanCableId();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, cables: [...(p.cables ?? []), { ...item, id }] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanCable: (pageId, id, patch, continuing) => {
    const state = get();
    if (!continuing) pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, cables: (p.cables ?? []).map((x) => x.id === id ? { ...x, ...patch } : x) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanCable: (pageId, id) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, cables: (p.cables ?? []).filter((x) => x.id !== id) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanTrasse: (pageId, item) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanTrasseId();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, trassen: [...(p.trassen ?? []), { ...item, id }] })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  addSteigepunkt: (pageId, positionMm, bereich) => {
    const state = get();
    // The storeys come from the plans' names until they are set by hand.
    const pages = state.pages.map((p) => {
      if (p.type !== "floorplan" || (p as FloorplanPage).geschoss !== undefined) return p;
      const g = geschossAusName(p.label);
      return g === undefined ? p : { ...p, geschoss: g };
    });
    const quelle = pages.find((p) => p.id === pageId);
    if (!quelle || quelle.type !== "floorplan") return "";
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const vergeben = new Set(alleSteigepunkte(pages).map((s) => s.id));
    let n = vergeben.size + 1;
    while (vergeben.has(`st-${n}`)) n++;
    const id = `st-${n}`;
    const orte = steigepunktOrte(pages, quelle as FloorplanPage, positionMm, id, naechsterName(pages), bereich);
    set({
      pages: pages.map((p) => (orte.has(p.id) ? { ...p, steigepunkte: [...((p as FloorplanPage).steigepunkte ?? []), orte.get(p.id)!] } : p)),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateSteigepunkt: (pageId, id, patch, continuing) => {
    const state = get();
    if (!continuing) pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: state.pages.map((p) => {
        if (p.type !== "floorplan" || !(p as FloorplanPage).steigepunkte?.some((s) => s.id === id)) return p;
        return {
          ...p,
          steigepunkte: (p as FloorplanPage).steigepunkte!.map((s) => s.id !== id ? s : {
            ...s,
            ...(patch.name !== undefined ? { name: patch.name } : {}),
            ...(patch.positionMm && p.id === pageId ? { positionMm: patch.positionMm, ausgerichtet: true } : {}),
          }),
        };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeSteigepunkt: (id, pageId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: state.pages.map((p) => {
        if (p.type !== "floorplan" || (pageId && p.id !== pageId) || !(p as FloorplanPage).steigepunkte?.some((s) => s.id === id)) return p;
        return { ...p, steigepunkte: (p as FloorplanPage).steigepunkte!.filter((s) => s.id !== id) };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  setSteigepunktBereich: (pageId, id, bereich) => {
    const state = get();
    const quelle = state.pages.find((p) => p.id === pageId) as FloorplanPage | undefined;
    const punkt = quelle?.steigepunkte?.find((s) => s.id === id);
    if (!quelle || !punkt) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const orte = steigepunktOrte(state.pages, quelle, punkt.positionMm, id, punkt.name, bereich);
    set({
      pages: state.pages.map((p) => {
        if (p.type !== "floorplan" || p.id === pageId) return p;
        const plan = p as FloorplanPage;
        const hat = plan.steigepunkte?.some((s) => s.id === id);
        if (orte.has(p.id)) return hat ? p : { ...p, steigepunkte: [...(plan.steigepunkte ?? []), orte.get(p.id)!] };
        return hat ? { ...p, steigepunkte: plan.steigepunkte!.filter((s) => s.id !== id) } : p;
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  setFloorplanRooms: (pageId, rooms) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, rooms })), undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  addFloorplanRoom: (pageId, room) => {
    const state = get();
    const page = state.pages.find((p) => p.id === pageId) as FloorplanPage | undefined;
    if (!page || page.type !== "floorplan") return "";
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = naechsteRaumId(page.rooms ?? []);
    set({ pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, rooms: [...(p.rooms ?? []), { ...room, id }] })), undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanRoom: (pageId, id, patch, continuing) => {
    const state = get();
    if (!continuing) pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, rooms: (p.rooms ?? []).map((x) => x.id === id ? { ...x, ...patch } : x) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanRoom: (pageId, id) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, rooms: (p.rooms ?? []).filter((x) => x.id !== id) })), undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  updateFloorplanTrasse: (pageId, id, patch, continuing) => {
    const state = get();
    if (!continuing) pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, trassen: (p.trassen ?? []).map((x) => x.id === id ? { ...x, ...patch } : x) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanTrasse: (pageId, id) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, trassen: (p.trassen ?? []).filter((x) => x.id !== id) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanStructures: (pageId, structures) => {
    if (structures.length === 0) return [];
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const ids = structures.map(() => nextFloorplanStructureId());
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        structures: [...(p.structures ?? []), ...structures.map((s, i) => ({ ...s, id: ids[i] }))],
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return ids;
  },

  updateFloorplanStructure: (pageId, structureId, patch, continuing) => {
    const state = get();
    if (!continuing) pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        structures: (p.structures ?? []).map((s) => s.id === structureId ? { ...s, ...patch } : s),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanStructure: (pageId, structureId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, structures: (p.structures ?? []).filter((s) => s.id !== structureId) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanDimension: (pageId, dim) => {
    if (Math.hypot(dim.toMm.x - dim.fromMm.x, dim.toMm.y - dim.fromMm.y) <= 0.01) return null;
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanDimensionId();
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        dimensions: [...(p.dimensions ?? []), { id, fromMm: { ...dim.fromMm }, toMm: { ...dim.toMm } }],
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  removeFloorplanDimension: (pageId, dimensionId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({ ...p, dimensions: (p.dimensions ?? []).filter((d) => d.id !== dimensionId) })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  setWallMaterial: (material, spec) => {
    const state = get();
    const next = { ...(state.wallMaterials ?? {}) };
    // Clearing an override falls back to the calibrated default rather than to zero.
    if (spec) next[material] = spec; else delete next[material];
    set({ wallMaterials: Object.keys(next).length ? next : undefined });
    get().saveToLocalStorage();
  },

  updateFloorplanHeatmap: (pageId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        heatmap: { ...DEFAULT_HEATMAP, ...(p.heatmap ?? {}), ...patch },
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  updateFloorplanSplMap: (pageId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        splMap: { ...DEFAULT_SPL_MAP, ...(p.splMap ?? {}), ...patch },
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addSimulationPage: (sourcePageId) => {
    const state = get();
    const source = state.pages.find((p) => p.id === sourcePageId);
    if (!source || source.type !== "floorplan" || source.simulationOf) return "";
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextFloorplanPageId();
    const page = newSimulationPage(id, source, simulationPagesOf(sourcePageId, state.pages), DEFAULT_SPL_MAP);
    // Right after its floorplan in the tab row, behind any it already has.
    const at = state.pages.reduce((last, p, i) => (p.id === sourcePageId || (p.type === "floorplan" && p.simulationOf === sourcePageId) ? i : last), -1);
    const pages = [...state.pages.slice(0, at + 1), page, ...state.pages.slice(at + 1)];
    set({ pages, activePage: id, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanSimulation: (pageId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) =>
        p.simulationOf ? { ...p, simulation: { view: "plan", ...(p.simulation ?? {}), ...patch } } : p),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  saveSimulationSnapshot: (pageId, symbolIds, name) => {
    const state = get();
    const page = state.pages.find((p) => p.id === pageId);
    const source = simulationSource(page, state.pages);
    if (!source || !isSimulationPage(page)) return "";
    const have = page.simulation?.snapshots ?? [];
    const n = have.reduce((max, s) => Math.max(max, Number(/^snap-(\d+)$/.exec(s.id)?.[1] ?? 0)), 0) + 1;
    const ids = new Set(symbolIds);
    const snapshot = {
      id: `snap-${n}`,
      name: name?.trim() || `Snapshot ${n}`,
      speakers: captureArrangement(source.symbols.filter((sym) => ids.has(sym.id))),
    };
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        simulation: { view: "plan", ...(p.simulation ?? {}), snapshots: [...have, snapshot] },
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return snapshot.id;
  },

  applySimulationSnapshot: (pageId, snapshotId) => {
    const state = get();
    const page = state.pages.find((p) => p.id === pageId);
    const source = simulationSource(page, state.pages);
    const snapshot = isSimulationPage(page) ? page.simulation?.snapshots?.find((s) => s.id === snapshotId) : undefined;
    if (!source || !snapshot) return;
    const patches = arrangementPatches(snapshot.speakers, source.symbols);
    if (Object.keys(patches).length === 0) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, source.id, (p) => ({
        ...p,
        symbols: p.symbols.map((sym) => {
          const patch = patches[sym.id];
          if (!patch) return sym;
          const next = { ...sym, positionMm: patch.positionMm, rotationDeg: patch.rotationDeg, speaker: patch.speaker };
          if (next.rotationDeg === undefined) delete next.rotationDeg;
          if (next.speaker === undefined) delete next.speaker;
          return next;
        }),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  renameSimulationSnapshot: (pageId, snapshotId, name) => {
    const state = get();
    if (!name.trim()) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) =>
        p.simulation?.snapshots
          ? { ...p, simulation: { ...p.simulation, snapshots: p.simulation.snapshots.map((s) => (s.id === snapshotId ? { ...s, name: name.trim() } : s)) } }
          : p),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeSimulationSnapshot: (pageId, snapshotId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        if (!p.simulation?.snapshots) return p;
        const rest = p.simulation.snapshots.filter((s) => s.id !== snapshotId);
        const { snapshots: _gone, ...without } = p.simulation;
        void _gone;
        return { ...p, simulation: rest.length ? { ...p.simulation, snapshots: rest } : without };
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanListeningArea: (pageId, area) => {
    const state = get();
    const page = state.pages.find((p) => p.id === pageId);
    const used = page && page.type === "floorplan" ? (page.listeningAreas ?? []) : [];
    // Numbered within the plan: an area never leaves its plan, so no project-wide counter
    // has to survive saving and loading.
    const n = used.reduce((max, a) => Math.max(max, Number(/^la-(\d+)$/.exec(a.id)?.[1] ?? 0)), 0) + 1;
    const id = `la-${n}`;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        listeningAreas: [...(p.listeningAreas ?? []), { ...area, id, pointsMm: area.pointsMm.map((pt) => ({ ...pt })) }],
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanListeningArea: (pageId, areaId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        listeningAreas: (p.listeningAreas ?? []).map((a) => {
          if (a.id !== areaId) return a;
          const next = { ...a, ...patch };
          if (patch.name !== undefined && !patch.name.trim()) delete next.name;
          if ("slope" in patch && !patch.slope) delete next.slope;
          if ("targetDb" in patch && patch.targetDb === undefined) delete next.targetDb;
          return next;
        }),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addFloorplanSplProbe: (pageId, probe) => {
    const state = get();
    const page = state.pages.find((p) => p.id === pageId);
    const used = page && page.type === "floorplan" ? (page.splProbes ?? []) : [];
    const n = used.reduce((max, a) => Math.max(max, Number(/^mp-(\d+)$/.exec(a.id)?.[1] ?? 0)), 0) + 1;
    const id = `mp-${n}`;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        splProbes: [...(p.splProbes ?? []), { ...probe, id, positionMm: { ...probe.positionMm } }],
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
    return id;
  },

  updateFloorplanSplProbe: (pageId, probeId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => ({
        ...p,
        splProbes: (p.splProbes ?? []).map((a) => {
          if (a.id !== probeId) return a;
          const next = { ...a, ...patch };
          if (patch.name !== undefined && !patch.name.trim()) delete next.name;
          return next;
        }),
      })),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanSplProbe: (pageId, probeId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        const rest = (p.splProbes ?? []).filter((a) => a.id !== probeId);
        const { splProbes: _gone, ...without } = p;
        void _gone;
        return rest.length ? { ...p, splProbes: rest } : (without as typeof p);
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  removeFloorplanListeningArea: (pageId, areaId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      pages: mapFloorplanPage(state.pages, pageId, (p) => {
        const rest = (p.listeningAreas ?? []).filter((a) => a.id !== areaId);
        // The last area gone leaves the plan as it was before the first: no empty list in the file.
        const { listeningAreas: _gone, ...without } = p;
        void _gone;
        return rest.length ? { ...p, listeningAreas: rest } : (without as typeof p);
      }),
      undoSize: undoStack.length, redoSize: 0,
    });
    get().saveToLocalStorage();
  },

  addViewport: (pageId, viewportData) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = nextViewportId();
    const viewport: PrintViewport = { showStats: true, ...viewportData, id };
    const updatedPages = state.pages.map((p): SchematicPage => {
      if (p.id !== pageId || p.type !== "print-sheet") return p;
      return { ...p, viewports: [...p.viewports, viewport] };
    });
    set({ pages: updatedPages, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
    return id;
  },

  updateViewport: (pageId, viewportId, patch) => {
    const state = get();
    const updatedPages = state.pages.map((p): SchematicPage => {
      if (p.id !== pageId || p.type !== "print-sheet") return p;
      return { ...p, viewports: p.viewports.map((v) => v.id === viewportId ? { ...v, ...patch } : v) };
    });
    set({ pages: updatedPages });
    // Driven per pointer-move while dragging/resizing a print-sheet viewport —
    // same every-frame serialization cost as node drags (#384).
    scheduleAutosave();
  },

  removeViewport: (pageId, viewportId) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const updatedPages = state.pages.map((p): SchematicPage => {
      if (p.id !== pageId || p.type !== "print-sheet") return p;
      return { ...p, viewports: p.viewports.filter((v) => v.id !== viewportId) };
    });
    set({ pages: updatedPages, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  setPrintSheetPaper: (pageId, paperId, orientation, customWidthIn, customHeightIn) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const updatedPages = state.pages.map((p): SchematicPage => {
      if (p.id !== pageId || p.type !== "print-sheet") return p;
      return { ...p, paperId, orientation, customWidthIn, customHeightIn };
    });
    set({ pages: updatedPages, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  moveRackToPage: (srcPageId, rackId, dstPageId) => {
    const state = get();
    const srcPage = state.pages.find((p) => p.id === srcPageId && p.type === "rack-elevation") as RackElevationPage | undefined;
    const dstPage = state.pages.find((p) => p.id === dstPageId && p.type === "rack-elevation") as RackElevationPage | undefined;
    if (!srcPage || !dstPage) return;
    const rack = srcPage.racks.find((r) => r.id === rackId);
    if (!rack) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const rackPlacements = srcPage.placements.filter((p) => p.rackId === rackId);
    const rackAccessories = srcPage.accessories.filter((a) => a.rackId === rackId);

    const updatedPages = state.pages.map((p): SchematicPage => {
      if (p.type === "print-sheet") {
        // Rewrite viewport refs that point to the moved rack
        return {
          ...p,
          viewports: p.viewports.map((v) =>
            v.rackRefPageId === srcPageId && v.rackRefId === rackId
              ? { ...v, rackRefPageId: dstPageId }
              : v
          ),
        };
      }
      if (p.type !== "rack-elevation") return p;
      if (p.id === srcPageId) {
        return {
          ...p,
          racks: p.racks.filter((r) => r.id !== rackId),
          placements: p.placements.filter((pl) => pl.rackId !== rackId),
          accessories: p.accessories.filter((a) => a.rackId !== rackId),
        };
      }
      if (p.id === dstPageId) {
        return {
          ...p,
          racks: [...p.racks, rack],
          placements: [...p.placements, ...rackPlacements],
          accessories: [...p.accessories, ...rackAccessories],
        };
      }
      return p;
    });

    // Update the linked room's linkedRackPageId to point to the new page
    const updatedNodes = rack.linkedRoomId
      ? state.nodes.map((n): SchematicNode =>
          n.id === rack.linkedRoomId
            ? { ...n, data: { ...n.data, linkedRackPageId: dstPageId } } as SchematicNode
            : n
        )
      : state.nodes;

    set({ pages: updatedPages, nodes: updatedNodes, undoSize: undoStack.length, redoSize: 0 });
    get().saveToLocalStorage();
  },

  /** Drop stored underlay sources no page references any more. Called after a project is
   *  loaded, so the plans of projects the user has moved on from do not sit in storage
   *  forever. Deliberately not called when an underlay is removed: undo can bring it back,
   *  and a few megabytes held for the session is cheaper than a broken undo. */
  pruneUnderlaySources: () => {
    const keys = get().pages.flatMap((p) => (p.type === "floorplan" && p.underlay?.sourceKey ? [p.underlay.sourceKey] : []));
    void pruneUnderlaySources(keys);
  },

  /** Re-arm autosave after a CONFIRMED successful write to durable storage.
   *  A failed initial hydrate leaves `hydrated` false so autosave can't clobber
   *  the still-recoverable saved copy (#240). Once the user's work is safely on
   *  disk or in the cloud that protection has done its job, so persistence
   *  resumes and the unreadable blob is replaced with current state.
   *
   *  Call this ONLY after the write resolves — never optimistically alongside
   *  `adoptLocalFile`, which MenuBar invokes BEFORE `writeToFileHandle` settles
   *  and even when `importFromJSON` just threw. Arming there would overwrite the
   *  recoverable copy on a failed write, which is the exact loss this prevents. */
  resumeAutosave: () => {
    if (hydrated) return;      // normal case — keep the hot save path cheap
    hydrated = true;
    get().saveToLocalStorage();
  },

  saveToLocalStorage: () => {
    // A save of current state supersedes any pending debounced autosave — clear it so a
    // discrete action right after a gesture doesn't re-serialize the document 250ms later.
    if (autosaveTimer !== null) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    if (deferredSave) {
      deferredSave.pending = true;
      return;
    }
    if (geste) {
      geste.save = true;
      return;
    }
    if (!hydrated) return;
    const state = get();
    const data: SchematicFile = {
      version: CURRENT_SCHEMA_VERSION,
      name: state.schematicName,
      // `selected` is transient UI state on both nodes and edges: persisting it
      // resurrects a stale selection on reload, which the next Delete keypress
      // would then operate on.
      nodes: state.nodes.map(({ selected: _s, ...rest }) => rest) as SchematicNode[],
      edges: state.edges.map(({ zIndex: _, selected: _s, ...rest }) => rest) as ConnectionEdge[],
      ownedGear: state.ownedGear.length > 0 ? state.ownedGear : undefined,
      customTypes: embeddedTypesFor(state.nodes, state.edges, state.pages),
      signalColors: state.signalColors,
      wallMaterials: state.wallMaterials,
      signalLineStyles: state.signalLineStyles,
      printPaperId: state.printPaperId,
      printOrientation: state.printOrientation,
      printScale: state.printScale,
      printCustomWidthIn: state.printPaperId === "custom" ? state.printCustomWidthIn : undefined,
      printCustomHeightIn: state.printPaperId === "custom" ? state.printCustomHeightIn : undefined,
      printOriginOffsetX: state.printOriginOffsetX || undefined,
      printOriginOffsetY: state.printOriginOffsetY || undefined,
      titleBlock: state.titleBlock,
      companyProfile: hasProfileContent(state.companyProfile) ? state.companyProfile : undefined,
      titleBlockLayout: state.titleBlockLayout,
      hiddenSignalTypes: state.hiddenSignalTypes ? state.hiddenSignalTypes.split(",") as SignalType[] : undefined,
      hiddenPinSignalTypes: state.hiddenPinSignalTypes ? state.hiddenPinSignalTypes.split(",") as SignalType[] : undefined,
      hideUnconnectedPorts: state.hideUnconnectedPorts || undefined,
      showPortCounts: state.showPortCounts || undefined,
      templateHiddenSignals: Object.keys(state.templateHiddenSignals).length > 0 ? state.templateHiddenSignals : undefined,
      templatePresets: Object.keys(state.templatePresets).length > 0 ? state.templatePresets : undefined,
      favoriteTemplates: state.favoriteTemplates.length > 0 ? state.favoriteTemplates : undefined,
      reportLayouts: Object.keys(state.reportLayouts).length > 0 ? state.reportLayouts : undefined,
      reportHiddenColumns: Object.keys(state.reportHiddenColumns).length > 0 ? state.reportHiddenColumns : undefined,
      globalReportHeaderLayout: state.globalReportHeaderLayout ?? undefined,
      globalReportFooterLayout: state.globalReportFooterLayout ?? undefined,
      scrollConfig: isDefaultScrollConfig(state.scrollConfig) ? undefined : state.scrollConfig,
      cableNamingScheme: state.cableNamingScheme !== "type-prefix" ? state.cableNamingScheme : undefined,
      labelCase: state.labelCase !== "as-typed" ? state.labelCase : undefined,
      currency: state.currency !== "USD" ? state.currency : undefined,
      status: state.status,
      panMode: state.panMode !== "select-first" ? state.panMode : undefined,
      showLineJumps: !state.showLineJumps ? false : undefined,
      showFacePlateDetail: state.showFacePlateDetail ? true : undefined,
      showCableIdLabels: !state.showCableIdLabels ? false : undefined,
      showCustomLabels: !state.showCustomLabels ? false : undefined,
      showCableLengthLabels: state.showCableLengthLabels ? true : undefined,
      cableIdGap: state.cableIdGap !== 4 ? state.cableIdGap : undefined,
      cableIdMidOffset: state.cableIdMidOffset !== 0 ? state.cableIdMidOffset : undefined,
      cableIdLabelMode: state.cableIdLabelMode !== "endpoint" ? state.cableIdLabelMode : undefined,
      stubLabelShowArrow: state.stubLabelShowArrow !== DEFAULT_STUB_LABEL_SHOW_ARROW ? state.stubLabelShowArrow : undefined,
      stubLabelShowPort: state.stubLabelShowPort !== DEFAULT_STUB_LABEL_SHOW_PORT ? state.stubLabelShowPort : undefined,
      stubLabelShowRoom: state.stubLabelShowRoom !== DEFAULT_STUB_LABEL_SHOW_ROOM ? state.stubLabelShowRoom : undefined,
      stubLabelPageMode: state.stubLabelPageMode !== DEFAULT_STUB_LABEL_PAGE_MODE ? state.stubLabelPageMode : undefined,
      defaultConnectionType: state.defaultConnectionType !== DEFAULT_CONNECTION_TYPE ? state.defaultConnectionType : undefined,
      useShortNames: state.useShortNames || undefined,
      wrapDeviceLabels: state.wrapDeviceLabels === false ? false : undefined,
      defaultDeviceHeaderColor: state.defaultDeviceHeaderColor,
      defaultStubLabelMode: state.defaultStubLabelMode,
      hideAdapters: state.hideAdapters || undefined,
      autoRoute: state.autoRoute === false ? false : undefined,
      edgeHitboxSize: state.edgeHitboxSize !== 10 ? state.edgeHitboxSize : undefined,
      categoryOrder: state.categoryOrder ?? undefined,
      showOwnedGearPane: state.showOwnedGearPane || undefined,
      libraryActiveTab: state.libraryActiveTab !== "devices" ? state.libraryActiveTab : undefined,
      printTitleBlockEnabled: state.printTitleBlockEnabled ? undefined : false,
      colorKeyEnabled: state.colorKeyEnabled || undefined,
      colorKeyCorner: state.colorKeyCorner !== "bottom-left" ? state.colorKeyCorner : undefined,
      colorKeyColumns: state.colorKeyColumns !== 1 ? state.colorKeyColumns : undefined,
      colorKeyPage: state.colorKeyPage !== "all" ? state.colorKeyPage : undefined,
      colorKeyOverrides: state.colorKeyOverrides && Object.keys(state.colorKeyOverrides).length > 0 ? state.colorKeyOverrides : undefined,
      pages: state.pages.length > 0 ? state.pages : undefined,
      cableCosts: state.cableCosts && Object.keys(state.cableCosts).length > 0 ? state.cableCosts : undefined,
      bundles: Object.keys(state.bundles).length > 0 ? state.bundles : undefined,
      roomDistances: state.roomDistances && Object.keys(state.roomDistances).length > 0 ? state.roomDistances : undefined,
      distanceSettings: state.distanceSettings,
      kabelEinstellungen: state.kabelEinstellungen,
      netzwerk: state.netzwerk,
    };
    // Persist cloud identity alongside autosave (not part of SchematicFile export)
    const blob: Record<string, unknown> = { ...data };
    if (state.cloudSchematicId) {
      blob.cloudSchematicId = state.cloudSchematicId;
      blob.cloudSavedAt = state.cloudSavedAt ?? undefined;
    }
    if (state.odooDrawing) blob.odooDrawing = state.odooDrawing;
    const json = JSON.stringify(blob);
    try {
      localStorage.setItem(STORAGE_KEY, json);
    } catch {
      // Storage full or unavailable — silently fail
    }
    const tab = tabStorage();
    try {
      tab?.setItem(TAB_STORAGE_KEY, json);
    } catch {
      // Too large for sessionStorage: drop the tab's copy rather than keep an older one,
      // which a reload would otherwise prefer over the newer shared state.
      try { tab?.removeItem(TAB_STORAGE_KEY); } catch { /* unavailable */ }
    }
  },

  loadFromLocalStorage: () => {
    try {
      // This tab's own state first (a reload), else what any tab saved last (a new tab).
      let own: string | null = null;
      try { own = tabStorage()?.getItem(TAB_STORAGE_KEY) ?? null; } catch { own = null; }
      const raw = own ?? localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        // Load default demo schematic for first-time visitors
        // Dynamically import to avoid bundling in the critical path
        import("./defaultSchematic.json").then((mod) => {
          // Only load if still empty (no race with user actions)
          if (get().nodes.length > 0) return;
          const data = migrateSchematic(mod.default) as SchematicFile;
          breakParentCycles(data.nodes);
          snapNodesToGrid(data.nodes);
          applyRoomLockState(data.nodes);
          syncCounters(data.nodes, data.edges);
          data.edges = ensureUniqueEdgeIds(removeOrphanedEdges(data.nodes, data.edges));
          data.edges = applyWaypointHeal(data.nodes, data.edges);
          // Heal-on-load: spawn break-in/out anchors for any pre-existing bundle (idempotent).
          data.nodes = reconcileBundleJunctions(data.nodes, data.edges);
          const colors = data.signalColors ?? {};
          applySignalColors(colors);
          saveSignalColors({ ...loadSignalColors(), ...colors });
          set({
            nodes: data.nodes,
            edges: data.edges,
            isDemo: true,
            schematicName: data.name ?? "Demo Schematic",
            ownedGear: data.ownedGear ?? [],
            documentTypes: normalizeTypeDefs(data.customTypes),
            signalColors: data.signalColors,
            wallMaterials: data.wallMaterials,
            signalLineStyles: data.signalLineStyles,
            printPaperId: data.printPaperId ?? "arch-d",
            printOrientation: data.printOrientation ?? "landscape",
            printScale: data.printScale ?? 1.0,
            printCustomWidthIn: data.printCustomWidthIn ?? 24,
            printCustomHeightIn: data.printCustomHeightIn ?? 36,
            printOriginOffsetX: data.printOriginOffsetX ?? 0,
            printOriginOffsetY: data.printOriginOffsetY ?? 0,
            titleBlock: data.titleBlock ?? { showName: "", venue: "", designer: "", engineer: "", date: "", drawingTitle: "", company: "", revision: "", logo: "", customFields: [] },
            titleBlockLayout: data.titleBlockLayout ?? createDefaultLayout(),
      companyProfile: data.companyProfile ?? loadCompanyProfile(),
            hiddenSignalTypes: data.hiddenSignalTypes?.length ? [...data.hiddenSignalTypes].sort().join(",") : "",
            hiddenPinSignalTypes: data.hiddenPinSignalTypes?.length ? [...data.hiddenPinSignalTypes].sort().join(",") : "",
            hideUnconnectedPorts: data.hideUnconnectedPorts ?? false,
            showPortCounts: data.showPortCounts ?? false,
            templateHiddenSignals: data.templateHiddenSignals ?? {},
            templatePresets: data.templatePresets ?? {},
            favoriteTemplates: data.favoriteTemplates ?? [],
            reportLayouts: data.reportLayouts ?? {},
            reportHiddenColumns: data.reportHiddenColumns ?? {},
            globalReportHeaderLayout: data.globalReportHeaderLayout ?? null,
            globalReportFooterLayout: data.globalReportFooterLayout ?? null,
            scrollConfig: resolveScrollConfig(data),
            cableNamingScheme: data.cableNamingScheme ?? "type-prefix",
            labelCase: resolveLabelCase(data.labelCase),
            currency: data.currency ?? "USD",
            status: data.status,
            panMode: (data.panMode === "pan-first" ? "pan-first" : "select-first") as PanMode,
            showLineJumps: data.showLineJumps ?? true,
            showFacePlateDetail: data.showFacePlateDetail ?? false,
            autoRoute: data.autoRoute ?? true,
            edgeHitboxSize: data.edgeHitboxSize ?? 10,
            showCableIdLabels: data.showCableIdLabels ?? data.showConnectionLabels ?? true,
            showConnectionLabels: data.showCableIdLabels ?? data.showConnectionLabels ?? true,
            showCustomLabels: data.showCustomLabels ?? true,
            showCableLengthLabels: data.showCableLengthLabels ?? false,
            cableIdGap: data.cableIdGap ?? 4,
            cableIdMidOffset: data.cableIdMidOffset ?? 0,
            cableIdLabelMode: data.cableIdLabelMode ?? "endpoint",
            stubLabelShowArrow: data.stubLabelShowArrow ?? DEFAULT_STUB_LABEL_SHOW_ARROW,
            stubLabelShowPort: data.stubLabelShowPort ?? DEFAULT_STUB_LABEL_SHOW_PORT,
            stubLabelShowRoom: data.stubLabelShowRoom ?? DEFAULT_STUB_LABEL_SHOW_ROOM,
            stubLabelPageMode: data.stubLabelPageMode ?? DEFAULT_STUB_LABEL_PAGE_MODE,
            defaultConnectionType: data.defaultConnectionType ?? DEFAULT_CONNECTION_TYPE,
            useShortNames: data.useShortNames ?? false,
            wrapDeviceLabels: data.wrapDeviceLabels ?? true,
            defaultDeviceHeaderColor: normalizeHeaderColor(data.defaultDeviceHeaderColor),
            defaultStubLabelMode: normalizeStubLabelMode(data.defaultStubLabelMode),
            hideAdapters: data.hideAdapters ?? false,
            categoryOrder: data.categoryOrder ?? null,
            showOwnedGearPane: data.showOwnedGearPane ?? false,
            libraryActiveTab: data.showOwnedGearPane ? (data.libraryActiveTab ?? "devices") : "devices",
            printTitleBlockEnabled: data.printTitleBlockEnabled ?? true,
            colorKeyEnabled: data.colorKeyEnabled ?? false,
            colorKeyCorner: data.colorKeyCorner ?? "bottom-left",
            colorKeyColumns: data.colorKeyColumns ?? 1,
            colorKeyPage: data.colorKeyPage ?? "all",
            colorKeyOverrides: data.colorKeyOverrides ?? undefined,
            pages: data.pages ?? [],
            cableCosts: data.cableCosts ?? undefined,
            bundles: data.bundles ?? {},
            roomDistances: data.roomDistances ?? undefined,
            distanceSettings: data.distanceSettings ?? undefined,
            kabelEinstellungen: data.kabelEinstellungen ?? undefined,
            netzwerk: ohneExport(data.netzwerk) ?? leeresNetzwerk(),
            loadSeq: get().loadSeq + 1,
          });
          // Same ordering as the main load path: arm autosave before the
          // post-load side-effect so a throw can't disable autosave or escape as
          // an unhandled rejection.
          hydrated = true;
          try {
            if (data.pages?.length) syncRackCounters(data.pages);
          } catch (err) {
            console.error("Post-load side-effect failed (demo still loaded):", err);
          }
          get().saveToLocalStorage();
          get().pruneUnderlaySources();
        }).catch((err) => {
          // First-run only: localStorage was empty, so there is no saved copy to
          // protect. Arm autosave anyway so the visitor's own edits on the blank
          // canvas still persist, and log the demo-load failure so it isn't silent.
          hydrated = true;
          console.error("Failed to load the demo schematic:", err);
        });
        return false;
      }
      const parsed = JSON.parse(raw);
      const data = migrateSchematic(parsed) as SchematicFile;
      breakParentCycles(data.nodes);
      snapNodesToGrid(data.nodes);
      applyRoomLockState(data.nodes);
      syncCounters(data.nodes, data.edges);
      data.edges = ensureUniqueEdgeIds(removeOrphanedEdges(data.nodes, data.edges));
      data.edges = applyWaypointHeal(data.nodes, data.edges);
      // Heal-on-load: spawn break-in/out anchors for any pre-existing bundle (idempotent).
      data.nodes = reconcileBundleJunctions(data.nodes, data.edges);
      // Always apply colors — if file has none, reset to defaults
      const colors = data.signalColors ?? {};
      applySignalColors(colors);
      saveSignalColors({ ...loadSignalColors(), ...colors });
      set({
        nodes: data.nodes,
        edges: data.edges,
        schematicName: data.name ?? "Untitled Schematic",
        ownedGear: data.ownedGear ?? [],
        documentTypes: normalizeTypeDefs(data.customTypes),
        signalColors: data.signalColors,
        wallMaterials: data.wallMaterials,
        signalLineStyles: data.signalLineStyles,
        printPaperId: data.printPaperId ?? "arch-d",
        printOrientation: data.printOrientation ?? "landscape",
        printScale: data.printScale ?? 1.0,
        printCustomWidthIn: data.printCustomWidthIn ?? 24,
        printCustomHeightIn: data.printCustomHeightIn ?? 36,
        printOriginOffsetX: data.printOriginOffsetX ?? 0,
        printOriginOffsetY: data.printOriginOffsetY ?? 0,
        titleBlock: data.titleBlock ?? { showName: "", venue: "", designer: "", engineer: "", date: "", drawingTitle: "", company: "", revision: "", logo: "", customFields: [] },
        titleBlockLayout: data.titleBlockLayout ?? createDefaultLayout(),
      companyProfile: data.companyProfile ?? loadCompanyProfile(),
        hiddenSignalTypes: data.hiddenSignalTypes?.length ? [...data.hiddenSignalTypes].sort().join(",") : "",
        hiddenPinSignalTypes: data.hiddenPinSignalTypes?.length ? [...data.hiddenPinSignalTypes].sort().join(",") : "",
        hideUnconnectedPorts: data.hideUnconnectedPorts ?? false,
        showPortCounts: data.showPortCounts ?? false,
        templateHiddenSignals: data.templateHiddenSignals ?? {},
        templatePresets: data.templatePresets ?? {},
        favoriteTemplates: data.favoriteTemplates ?? [],
        reportLayouts: data.reportLayouts ?? {},
        reportHiddenColumns: data.reportHiddenColumns ?? {},
        globalReportHeaderLayout: data.globalReportHeaderLayout ?? null,
        globalReportFooterLayout: data.globalReportFooterLayout ?? null,
        scrollConfig: resolveScrollConfig(data),
        cableNamingScheme: data.cableNamingScheme ?? "type-prefix",
        labelCase: resolveLabelCase(data.labelCase),
        currency: data.currency ?? "USD",
        status: data.status,
        panMode: (data.panMode === "pan-first" ? "pan-first" : "select-first") as PanMode,
        showLineJumps: data.showLineJumps ?? true,
        showFacePlateDetail: data.showFacePlateDetail ?? false,
        showCableIdLabels: data.showCableIdLabels ?? data.showConnectionLabels ?? true,
        showConnectionLabels: data.showCableIdLabels ?? data.showConnectionLabels ?? true,
        showCustomLabels: data.showCustomLabels ?? true,
        showCableLengthLabels: data.showCableLengthLabels ?? false,
        cableIdGap: data.cableIdGap ?? 4,
        cableIdMidOffset: data.cableIdMidOffset ?? 0,
        cableIdLabelMode: data.cableIdLabelMode ?? "endpoint",
        stubLabelShowArrow: data.stubLabelShowArrow ?? DEFAULT_STUB_LABEL_SHOW_ARROW,
        stubLabelShowPort: data.stubLabelShowPort ?? DEFAULT_STUB_LABEL_SHOW_PORT,
        stubLabelShowRoom: data.stubLabelShowRoom ?? DEFAULT_STUB_LABEL_SHOW_ROOM,
        stubLabelPageMode: data.stubLabelPageMode ?? DEFAULT_STUB_LABEL_PAGE_MODE,
        defaultConnectionType: data.defaultConnectionType ?? DEFAULT_CONNECTION_TYPE,
        useShortNames: data.useShortNames ?? false,
        wrapDeviceLabels: data.wrapDeviceLabels ?? true,
        defaultDeviceHeaderColor: normalizeHeaderColor(data.defaultDeviceHeaderColor),
        defaultStubLabelMode: normalizeStubLabelMode(data.defaultStubLabelMode),
        hideAdapters: data.hideAdapters ?? false,
        autoRoute: data.autoRoute ?? true,
        edgeHitboxSize: data.edgeHitboxSize ?? 10,
        categoryOrder: data.categoryOrder ?? null,
        showOwnedGearPane: data.showOwnedGearPane ?? false,
        libraryActiveTab: data.showOwnedGearPane ? (data.libraryActiveTab ?? "devices") : "devices",
        printTitleBlockEnabled: data.printTitleBlockEnabled ?? true,
        colorKeyEnabled: data.colorKeyEnabled ?? false,
        colorKeyCorner: data.colorKeyCorner ?? "bottom-left",
        colorKeyColumns: data.colorKeyColumns ?? 1,
        colorKeyPage: data.colorKeyPage ?? "all",
        colorKeyOverrides: data.colorKeyOverrides ?? undefined,
        pages: data.pages ?? [],
        cableCosts: data.cableCosts ?? undefined,
        bundles: data.bundles ?? {},
        roomDistances: data.roomDistances ?? undefined,
        distanceSettings: data.distanceSettings ?? undefined,
        kabelEinstellungen: data.kabelEinstellungen ?? undefined,
        netzwerk: ohneExport(data.netzwerk) ?? leeresNetzwerk(),
        // Restore cloud identity from autosave (not part of SchematicFile)
        cloudSchematicId: parsed.cloudSchematicId ?? null,
        cloudSavedAt: parsed.cloudSavedAt ?? null,
        odooDrawing: parseOdooDrawingRef(parsed.odooDrawing),
        loadSeq: get().loadSeq + 1,
      });
      // The schematic is committed to state above; arm autosave here, BEFORE the
      // post-load side-effect, so a throw below can neither strand a loaded
      // schematic with autosave off nor mislabel it as a failed load (#176).
      hydrated = true;
      try {
        if (data.pages?.length) syncRackCounters(data.pages);
      } catch (err) {
        console.error("Post-load side-effect failed (schematic still loaded):", err);
      }
      return true;
    } catch (err) {
      // Reaching here means the load failed BEFORE the schematic was committed to
      // state (bad JSON / migration / heal), so the canvas is still blank. Leave
      // `hydrated` false so autosave stays a no-op and can't overwrite the saved
      // copy still on disk with this empty state. Surface the failure instead of
      // blanking silently; New / Open / Import re-arm autosave for a fresh document.
      console.error("Failed to load saved schematic from localStorage:", err);
      get().addToast(
        t("Couldn't open your last saved schematic. Autosave is paused so your saved copy isn't overwritten — starting a new schematic, opening a file, or importing one resumes it."),
        "error",
      );
      return false;
    }
  },

  exportToJSONWithSources: async () => {
    const data = mitStand(get().exportToJSON());
    const keys = get().pages.flatMap((p) => (p.type === "floorplan" && p.underlay?.sourceKey ? [p.underlay.sourceKey] : []));
    if (keys.length === 0) return data;
    return { ...data, underlaySources: await collectUnderlaySources(keys) };
  },

  exportToJSON: () => {
    const state = get();
    return {
      version: CURRENT_SCHEMA_VERSION,
      name: state.schematicName,
      nodes: state.nodes.map(({ selected: _s, ...rest }) => rest) as SchematicNode[],
      edges: state.edges.map(({ zIndex: _, selected: _s, ...rest }) => rest) as ConnectionEdge[],
      customTemplates: state.customTemplates.length > 0 ? state.customTemplates : undefined,
      // The embedded library templates' ports count too, so they open with their types.
      customTypes: embeddedTypesFor(state.nodes, state.edges, state.customTemplates, state.pages),
      ownedGear: state.ownedGear.length > 0 ? state.ownedGear : undefined,
      signalColors: state.signalColors,
      wallMaterials: state.wallMaterials,
      signalLineStyles: state.signalLineStyles,
      printPaperId: state.printPaperId,
      printOrientation: state.printOrientation,
      printScale: state.printScale,
      printCustomWidthIn: state.printPaperId === "custom" ? state.printCustomWidthIn : undefined,
      printCustomHeightIn: state.printPaperId === "custom" ? state.printCustomHeightIn : undefined,
      printOriginOffsetX: state.printOriginOffsetX || undefined,
      printOriginOffsetY: state.printOriginOffsetY || undefined,
      titleBlock: state.titleBlock,
      companyProfile: hasProfileContent(state.companyProfile) ? state.companyProfile : undefined,
      titleBlockLayout: state.titleBlockLayout,
      hiddenSignalTypes: state.hiddenSignalTypes ? state.hiddenSignalTypes.split(",") as SignalType[] : undefined,
      hiddenPinSignalTypes: state.hiddenPinSignalTypes ? state.hiddenPinSignalTypes.split(",") as SignalType[] : undefined,
      hideUnconnectedPorts: state.hideUnconnectedPorts || undefined,
      showPortCounts: state.showPortCounts || undefined,
      templateHiddenSignals: Object.keys(state.templateHiddenSignals).length > 0 ? state.templateHiddenSignals : undefined,
      templatePresets: Object.keys(state.templatePresets).length > 0 ? state.templatePresets : undefined,
      favoriteTemplates: state.favoriteTemplates.length > 0 ? state.favoriteTemplates : undefined,
      reportLayouts: Object.keys(state.reportLayouts).length > 0 ? state.reportLayouts : undefined,
      reportHiddenColumns: Object.keys(state.reportHiddenColumns).length > 0 ? state.reportHiddenColumns : undefined,
      globalReportHeaderLayout: state.globalReportHeaderLayout ?? undefined,
      globalReportFooterLayout: state.globalReportFooterLayout ?? undefined,
      scrollConfig: isDefaultScrollConfig(state.scrollConfig) ? undefined : state.scrollConfig,
      cableNamingScheme: state.cableNamingScheme !== "type-prefix" ? state.cableNamingScheme : undefined,
      labelCase: state.labelCase !== "as-typed" ? state.labelCase : undefined,
      currency: state.currency !== "USD" ? state.currency : undefined,
      status: state.status,
      panMode: state.panMode !== "select-first" ? state.panMode : undefined,
      showLineJumps: !state.showLineJumps ? false : undefined,
      showFacePlateDetail: state.showFacePlateDetail ? true : undefined,
      showCableIdLabels: !state.showCableIdLabels ? false : undefined,
      showCustomLabels: !state.showCustomLabels ? false : undefined,
      showCableLengthLabels: state.showCableLengthLabels ? true : undefined,
      cableIdGap: state.cableIdGap !== 4 ? state.cableIdGap : undefined,
      cableIdMidOffset: state.cableIdMidOffset !== 0 ? state.cableIdMidOffset : undefined,
      cableIdLabelMode: state.cableIdLabelMode !== "endpoint" ? state.cableIdLabelMode : undefined,
      stubLabelShowArrow: state.stubLabelShowArrow !== DEFAULT_STUB_LABEL_SHOW_ARROW ? state.stubLabelShowArrow : undefined,
      stubLabelShowPort: state.stubLabelShowPort !== DEFAULT_STUB_LABEL_SHOW_PORT ? state.stubLabelShowPort : undefined,
      stubLabelShowRoom: state.stubLabelShowRoom !== DEFAULT_STUB_LABEL_SHOW_ROOM ? state.stubLabelShowRoom : undefined,
      stubLabelPageMode: state.stubLabelPageMode !== DEFAULT_STUB_LABEL_PAGE_MODE ? state.stubLabelPageMode : undefined,
      defaultConnectionType: state.defaultConnectionType !== DEFAULT_CONNECTION_TYPE ? state.defaultConnectionType : undefined,
      useShortNames: state.useShortNames || undefined,
      wrapDeviceLabels: state.wrapDeviceLabels === false ? false : undefined,
      defaultDeviceHeaderColor: state.defaultDeviceHeaderColor,
      defaultStubLabelMode: state.defaultStubLabelMode,
      hideAdapters: state.hideAdapters || undefined,
      autoRoute: state.autoRoute === false ? false : undefined,
      edgeHitboxSize: state.edgeHitboxSize !== 10 ? state.edgeHitboxSize : undefined,
      categoryOrder: state.categoryOrder ?? undefined,
      showOwnedGearPane: state.showOwnedGearPane || undefined,
      libraryActiveTab: state.libraryActiveTab !== "devices" ? state.libraryActiveTab : undefined,
      printTitleBlockEnabled: state.printTitleBlockEnabled ? undefined : false,
      colorKeyEnabled: state.colorKeyEnabled || undefined,
      colorKeyCorner: state.colorKeyCorner !== "bottom-left" ? state.colorKeyCorner : undefined,
      colorKeyColumns: state.colorKeyColumns !== 1 ? state.colorKeyColumns : undefined,
      colorKeyPage: state.colorKeyPage !== "all" ? state.colorKeyPage : undefined,
      colorKeyOverrides: state.colorKeyOverrides && Object.keys(state.colorKeyOverrides).length > 0 ? state.colorKeyOverrides : undefined,
      pages: state.pages.length > 0 ? state.pages : undefined,
      cableCosts: state.cableCosts && Object.keys(state.cableCosts).length > 0 ? state.cableCosts : undefined,
      bundles: Object.keys(state.bundles).length > 0 ? state.bundles : undefined,
      roomDistances: state.roomDistances && Object.keys(state.roomDistances).length > 0 ? state.roomDistances : undefined,
      distanceSettings: state.distanceSettings,
      kabelEinstellungen: state.kabelEinstellungen,
      netzwerk: mitExport(state),
    };
  },

  replaceContent: (data) => {
    const s = get();
    const before: Snapshot = structuredClone({ nodes: s.nodes, edges: s.edges, pages: s.pages, bundles: s.bundles, autoRoute: s.autoRoute, netzwerk: s.netzwerk });
    get().importFromJSON(data, {
      odooDrawing: s.odooDrawing,
      cloudSchematicId: s.cloudSchematicId,
      cloudSavedAt: s.cloudSavedAt,
      fileHandle: s.fileHandle,
      loadSeq: s.loadSeq,
      schematicName: s.schematicName,
    });
    undoStack.push(before);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
    set({ undoSize: undoStack.length, redoSize: 0 });
  },

  beforeBigAction: (action) => {
    try {
      bigActionHook?.(action);
    } catch (err) {
      console.error("beforeBigAction:", err);
    }
  },

  importFromJSON: (rawData, keep) => {
    rawData = repairMojibake(rawData) as SchematicFile;
    const data = migrateSchematic(rawData) as SchematicFile;
    let nodes = data.nodes ?? [];
    let edges = data.edges ?? [];
    // Sanitize note HTML to prevent XSS from malicious schematic files
    for (const node of nodes) {
      if (node.type === "note" && node.data && "html" in node.data) {
        (node.data as { html: string }).html = sanitizeNoteHtml((node.data as { html: string }).html);
      }
    }
    breakParentCycles(nodes);
    snapNodesToGrid(nodes);
    applyRoomLockState(nodes);
    syncCounters(nodes, edges);
    edges = ensureUniqueEdgeIds(removeOrphanedEdges(nodes, edges));
    edges = applyWaypointHeal(nodes, edges);
    // Heal-on-load: spawn break-in/out anchors for any imported bundle (idempotent).
    nodes = reconcileBundleJunctions(nodes, edges);
    // Merge imported custom templates with existing ones (avoid duplicates by template
    // key, and skip any that the bundled library already ships — older schematics still
    // embed the FACE house library that now lives in src/devices/face-library.ts).
    if (data.customTemplates?.length) {
      const existing = withStoredCustomTemplates(get().customTemplates);
      const existingKeys = new Set(existing.map((t) => templateKey(t)));
      const newTemplates = dropBundledDuplicates(data.customTemplates)
        .filter((t) => !existingKeys.has(templateKey(t)));
      if (newTemplates.length > 0) {
        const merged = [...existing, ...newTemplates];
        set({ customTemplates: merged });
        saveCustomTemplates(merged);
        // Templates joining the library bring the user types their ports use with them.
        importUserTypes(libraryTypesFor(normalizeTypeDefs(data.customTypes), newTemplates));
      }
    }
    // Always apply colors — if file has none, reset to defaults
    const colors = data.signalColors ?? {};
    applySignalColors(colors);
    saveSignalColors({ ...loadSignalColors(), ...colors });
    set({
      nodes,
      edges,
      schematicName: data.name ?? "Imported Schematic",
      isDemo: false,
      ownedGear: data.ownedGear ?? [],
      documentTypes: normalizeTypeDefs(data.customTypes),
      signalColors: data.signalColors,
      wallMaterials: data.wallMaterials,
      signalLineStyles: data.signalLineStyles,
      printPaperId: data.printPaperId ?? "arch-d",
      printOrientation: data.printOrientation ?? "landscape",
      printScale: data.printScale ?? 1.0,
      printCustomWidthIn: data.printCustomWidthIn ?? 24,
      printCustomHeightIn: data.printCustomHeightIn ?? 36,
      printOriginOffsetX: data.printOriginOffsetX ?? 0,
      printOriginOffsetY: data.printOriginOffsetY ?? 0,
      titleBlock: data.titleBlock ?? { showName: "", venue: "", designer: "", engineer: "", date: "", drawingTitle: "", company: "", revision: "", logo: "", customFields: [] },
      titleBlockLayout: data.titleBlockLayout ?? createDefaultLayout(),
      companyProfile: data.companyProfile ?? loadCompanyProfile(),
      hiddenSignalTypes: data.hiddenSignalTypes?.length ? [...data.hiddenSignalTypes].sort().join(",") : "",
      hiddenPinSignalTypes: data.hiddenPinSignalTypes?.length ? [...data.hiddenPinSignalTypes].sort().join(",") : "",
      hideUnconnectedPorts: data.hideUnconnectedPorts ?? false,
      showPortCounts: data.showPortCounts ?? false,
      templateHiddenSignals: data.templateHiddenSignals ?? {},
      templatePresets: data.templatePresets ?? {},
      favoriteTemplates: data.favoriteTemplates ?? [],
      reportLayouts: data.reportLayouts ?? {},
      reportHiddenColumns: data.reportHiddenColumns ?? {},
      globalReportHeaderLayout: data.globalReportHeaderLayout ?? null,
      globalReportFooterLayout: data.globalReportFooterLayout ?? null,
      scrollConfig: resolveScrollConfig(data),
      cableNamingScheme: data.cableNamingScheme ?? "type-prefix",
      labelCase: resolveLabelCase(data.labelCase),
      currency: data.currency ?? "USD",
      status: data.status,
      panMode: (data.panMode === "pan-first" ? "pan-first" : "select-first") as PanMode,
      showLineJumps: data.showLineJumps ?? true,
      showFacePlateDetail: data.showFacePlateDetail ?? false,
      showCableIdLabels: data.showCableIdLabels ?? data.showConnectionLabels ?? true,
      showConnectionLabels: data.showCableIdLabels ?? data.showConnectionLabels ?? true,
      showCustomLabels: data.showCustomLabels ?? true,
      showCableLengthLabels: data.showCableLengthLabels ?? false,
      cableIdGap: data.cableIdGap ?? 4,
      cableIdMidOffset: data.cableIdMidOffset ?? 0,
      cableIdLabelMode: data.cableIdLabelMode ?? "endpoint",
      stubLabelShowArrow: data.stubLabelShowArrow ?? DEFAULT_STUB_LABEL_SHOW_ARROW,
      stubLabelShowPort: data.stubLabelShowPort ?? DEFAULT_STUB_LABEL_SHOW_PORT,
      stubLabelShowRoom: data.stubLabelShowRoom ?? DEFAULT_STUB_LABEL_SHOW_ROOM,
      stubLabelPageMode: data.stubLabelPageMode ?? DEFAULT_STUB_LABEL_PAGE_MODE,
      defaultConnectionType: data.defaultConnectionType ?? DEFAULT_CONNECTION_TYPE,
      useShortNames: data.useShortNames ?? false,
      wrapDeviceLabels: data.wrapDeviceLabels ?? true,
      defaultDeviceHeaderColor: normalizeHeaderColor(data.defaultDeviceHeaderColor),
      defaultStubLabelMode: normalizeStubLabelMode(data.defaultStubLabelMode),
      hideAdapters: data.hideAdapters ?? false,
      autoRoute: data.autoRoute ?? true,
      edgeHitboxSize: data.edgeHitboxSize ?? 10,
      categoryOrder: data.categoryOrder ?? null,
      showOwnedGearPane: data.showOwnedGearPane ?? false,
      libraryActiveTab: data.showOwnedGearPane ? (data.libraryActiveTab ?? "devices") : "devices",
      printTitleBlockEnabled: data.printTitleBlockEnabled ?? true,
      colorKeyEnabled: data.colorKeyEnabled ?? false,
      colorKeyCorner: data.colorKeyCorner ?? "bottom-left",
      colorKeyColumns: data.colorKeyColumns ?? 1,
      colorKeyPage: data.colorKeyPage ?? "all",
      colorKeyOverrides: data.colorKeyOverrides ?? undefined,
      pages: data.pages ?? [],
      activePage: "schematic",
      cableCosts: data.cableCosts ?? undefined,
      bundles: data.bundles ?? {},
      roomDistances: data.roomDistances ?? undefined,
      distanceSettings: data.distanceSettings ?? undefined,
      kabelEinstellungen: data.kabelEinstellungen ?? undefined,
      netzwerk: ohneExport(data.netzwerk) ?? leeresNetzwerk(),
      // File imports and shared schematics always start as local-only
      cloudSchematicId: null,
      cloudSavedAt: null,
      odooDrawing: null,
      fileHandle: null,
      loadSeq: get().loadSeq + 1,
      // …except another state of the same drawing (replaceContent): one set, so nothing
      // watching the link ever sees it drop.
      ...(keep ?? {}),
    });
    // Re-arm autosave for this just-loaded document. If the initial localStorage
    // hydrate failed, `hydrated` is still false; without this an opened / imported
    // schematic (file, share link, or cloud) would silently never autosave.
    hydrated = true;
    // Post-load side-effects (ID counters + persistence). The schematic is
    // already committed to state above; a failure here must NOT propagate, or a
    // caller's try/catch mislabels a successfully-loaded file as invalid (#176).
    // They are guarded SEPARATELY so they can't take each other down: sharing one
    // try meant a bad `pages` shape threw past the persist, leaving the imported
    // schematic unsaved until the next edit — and on the recovery path (import
    // after a failed hydrate) a reload before that edit would drop the user back
    // onto the old unreadable blob.
    try {
      if (data.pages?.length) syncRackCounters(data.pages);
    } catch (err) {
      console.error("Post-import counter sync failed (schematic still loaded):", err);
    }
    try {
      saveCategoryOrder(data.categoryOrder ?? null);
      get().saveToLocalStorage();
      // Adopt the plan sources the file brought, then drop what nothing references. Order
      // matters: pruning first would delete what we are about to restore.
      void restoreUnderlaySources(data.underlaySources).then(() => get().pruneUnderlaySources());
    } catch (err) {
      console.error("Post-import persist failed (schematic still loaded):", err);
    }
  },

  importCsvData: (newNodes, newEdges) => {
    const state = get();
    get().beforeBigAction("Import into drawing");
    pushUndo({ nodes: state.nodes, edges: state.edges });

    const mergedNodes = [...state.nodes, ...newNodes];
    const mergedEdges = ensureUniqueEdgeIds([...state.edges, ...newEdges]);

    syncCounters(mergedNodes, mergedEdges);
    snapNodesToGrid(mergedNodes);

    set({
      nodes: renumberNodes(mergedNodes),
      edges: mergedEdges,
    });
    // A CSV import establishes real content the same way New / Open / Import do,
    // so it re-arms autosave too. Without this, importing after a failed initial
    // hydrate would leave `hydrated` false and every save below a silent no-op.
    hydrated = true;
    get().saveToLocalStorage();
  },

  newSchematic: (templateData?: SchematicFile) => {
    undoStack.length = 0;
    redoStack.length = 0;
    if (templateData) {
      // Load template as a new unsaved file
      get().importFromJSON(templateData);
      set({
        schematicName: "Untitled Schematic",
        isDemo: false,
        cloudSchematicId: null,
        cloudSavedAt: null,
        odooDrawing: null,
        fileHandle: null,
        undoSize: 0,
        redoSize: 0,
      });
    } else {
      set({
        nodes: [],
        edges: [],
        bundles: {},
        netzwerk: leeresNetzwerk(),
        schematicName: "Untitled Schematic",
        isDemo: false,
        ownedGear: [],
        cloudSchematicId: null,
        cloudSavedAt: null,
        odooDrawing: null,
        fileHandle: null,
        titleBlock: { showName: "", venue: "", designer: "", engineer: "", date: "", drawingTitle: "", company: "", revision: "", logo: "", customFields: [] },
        titleBlockLayout: createDefaultLayout(),
        printTitleBlockEnabled: true,
        hiddenSignalTypes: "",
        hiddenPinSignalTypes: "",
        hideUnconnectedPorts: false,
        showPortCounts: false,
        templateHiddenSignals: {},
        templatePresets: {},
        favoriteTemplates: [],
        documentTypes: {},
        reportLayouts: {},
        reportHiddenColumns: {},
        globalReportHeaderLayout: null,
        globalReportFooterLayout: null,
        scrollConfig: { ...DEFAULT_SCROLL_CONFIG },
        cableNamingScheme: "type-prefix",
        showLineJumps: true,
        showConnectionLabels: true,
        showCableIdLabels: true,
        showCustomLabels: true,
        showCableLengthLabels: false,
        cableIdGap: 4,
        cableIdMidOffset: 0,
        cableIdLabelMode: "endpoint" as "endpoint" | "midpoint",
        stubLabelShowArrow: DEFAULT_STUB_LABEL_SHOW_ARROW,
        stubLabelShowPort: DEFAULT_STUB_LABEL_SHOW_PORT,
        stubLabelShowRoom: DEFAULT_STUB_LABEL_SHOW_ROOM,
        stubLabelPageMode: DEFAULT_STUB_LABEL_PAGE_MODE,
        defaultConnectionType: DEFAULT_CONNECTION_TYPE,
        useShortNames: false,
        wrapDeviceLabels: false,
        // The project overrides reset with the document; the app preferences persist.
        defaultDeviceHeaderColor: undefined,
        defaultStubLabelMode: undefined,
        autoRoute: true,
        edgeHitboxSize: 10,
        panMode: DEFAULT_PAN_MODE,
        showOwnedGearPane: false,
        libraryActiveTab: "devices" as "devices" | "owned",
        undoSize: 0,
        redoSize: 0,
        pages: [],
        activePage: "schematic",
        loadSeq: get().loadSeq + 1,
      });
    }
    // Establishing a blank / template document also re-arms autosave in case the
    // initial localStorage hydrate had failed (which leaves `hydrated` false).
    hydrated = true;
    get().saveToLocalStorage();
  },

  setSchematicName: (name) => {
    set({ schematicName: name });
    get().saveToLocalStorage();
  },

  patchEdgeData: (edgeId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      edges: state.edges.map((e) => {
        if (e.id !== edgeId) return e;
        const merged = { ...e.data!, ...patch };
        // Remove keys explicitly set to undefined so they don't persist in JSON
        for (const k of Object.keys(patch) as (keyof typeof patch)[]) {
          if (patch[k] === undefined) delete (merged as Record<string, unknown>)[k];
        }
        const strokeAffectingKeys = ["color", "directAttach", "signalType"] as const;
        const strokeAffected = strokeAffectingKeys.some((k) => k in patch);
        if (strokeAffected) {
          const strokeWidth = merged.directAttach ? 1 : 2;
          return {
            ...e,
            data: merged,
            style: { ...e.style, stroke: resolveEdgeStroke(merged), strokeWidth },
          };
        }
        return { ...e, data: merged };
      }),
    });
    get().saveToLocalStorage();
  },

  patchStubLabelData: (nodeId, patch) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== "stub-label") return n;
        const merged = { ...(n.data as Record<string, unknown>), ...patch } as typeof n.data;
        for (const k of Object.keys(patch) as (keyof typeof patch)[]) {
          if (patch[k] === undefined) delete (merged as Record<string, unknown>)[k];
        }
        return { ...n, data: merged };
      }),
    });
    get().saveToLocalStorage();
  },

  setStubLabelMode: (nodeId, mode) => {
    const state = get();
    const tag = state.nodes.find((n) => n.id === nodeId && n.type === "stub-label");
    if (!tag) return;
    const linkedId = (tag.data as import("./types").StubLabelData).linkedConnectionId;
    // The tag and its partner — same linkedConnectionId, other end. Matching on the link
    // rather than on `side` also picks up a partner a #270-era file left in the other mode.
    const pairIds = new Set(
      state.nodes
        .filter((n) => n.type === "stub-label" && linkedId && (n.data as import("./types").StubLabelData).linkedConnectionId === linkedId)
        .map((n) => n.id),
    );
    pairIds.add(nodeId);
    // "full" is stored as unset, the way every tag saved before #270 reads.
    const stored = mode === DEFAULT_STUB_LABEL_MODE ? undefined : mode;
    const changed = state.nodes.some(
      (n) => pairIds.has(n.id) && (n.data as import("./types").StubLabelData).labelMode !== stored,
    );
    if (!changed) return;
    // One snapshot for the pair: undo puts both tags back together (#376).
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({
      nodes: state.nodes.map((n) => {
        if (!pairIds.has(n.id)) return n;
        const data = { ...(n.data as import("./types").StubLabelData) };
        if (stored) data.labelMode = stored;
        else delete data.labelMode;
        return { ...n, data } as typeof n;
      }),
    });
    get().saveToLocalStorage();
  },

  toggleStubLabelMode: (nodeId) => {
    const tag = get().nodes.find((n) => n.id === nodeId && n.type === "stub-label");
    if (!tag) return;
    const current = (tag.data as import("./types").StubLabelData).labelMode;
    get().setStubLabelMode(nodeId, current === "cableId" ? "full" : "cableId");
  },

  addTextStub: (nodeId, portId) => {
    const state = get();
    const device = state.nodes.find((n) => n.id === nodeId);
    if (!device || device.type !== "device") return;
    const port = (device.data as DeviceData).ports.find((p) => p.id === portId);
    if (!port) return;

    const nodeMap = new Map(state.nodes.map((n) => [n.id, n] as const));
    const positions = getPortAbsolutePositions(device, nodeMap, {
      useShortNames: state.useShortNames,
      wrapDeviceLabels: state.wrapDeviceLabels,
    });
    const wanted = portSide(port);
    // A port can expose two handles (bidirectional in/out, passthrough rear/front) on
    // opposite sides; anchor to the one on the port's natural outward side.
    const candidates = positions.filter((p) => p.portId === portId);
    const portPos =
      candidates.find((p) => p.side === wanted) ?? candidates[0];
    if (!portPos) return;

    const side = textStubSideForPort(portPos.side);
    const absPos = (n: SchematicNode): { x: number; y: number } => {
      let x = n.position.x;
      let y = n.position.y;
      let pid = n.parentId;
      while (pid) {
        const p = state.nodes.find((nn) => nn.id === pid);
        if (!p) break;
        x += p.position.x;
        y += p.position.y;
        pid = p.parentId;
      }
      return { x, y };
    };
    const boxAbs = textStubBoxPosition({ x: portPos.absX, y: portPos.absY }, side, STUB_W_EST);
    const parentId = device.parentId;
    const parentAbs = parentId
      ? absPos(state.nodes.find((n) => n.id === parentId)!)
      : { x: 0, y: 0 };

    const id = `text-stub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newNode: SchematicNode = {
      id,
      type: "text-stub",
      position: {
        x: Math.round(boxAbs.x - parentAbs.x),
        y: Math.round(boxAbs.y - parentAbs.y),
      },
      ...(parentId ? { parentId } : {}),
      zIndex: STUB_LABEL_Z_INDEX,
      selected: false,
      data: {
        text: "",
        signalType: port.signalType,
        anchorNodeId: nodeId,
        anchorPortId: portId,
        side,
        // Leave `placed` unset so the component re-anchors once React Flow has measured
        // the real box width (a wide text can shift a left-facing box's X).
      },
    } as SchematicNode;

    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ nodes: renumberNodes([...state.nodes, newNode]), portContextMenu: null });
    get().saveToLocalStorage();
    // Drop straight into edit mode so the user can type the note text.
    get().setEditingNodeId(id);
  },

  updateTextStubText: (nodeId, text) => {
    const state = get();
    let changed = false;
    const nodes = state.nodes.map((n) => {
      if (n.id !== nodeId || n.type !== "text-stub") return n;
      if ((n.data as import("./types").TextStubData).text === text) return n;
      changed = true;
      return { ...n, data: { ...n.data, text } };
    });
    if (!changed) return;
    set({ nodes });
    get().saveToLocalStorage();
  },

  setDefaultConnectionType: (type) => {
    set({ defaultConnectionType: type });
    get().saveToLocalStorage();
  },

  convertEdgeToStubs: (edgeId, opts) => {
    const state = get();
    const edge = state.edges.find((e) => e.id === edgeId);
    if (!edge) return;
    if (edge.data?.linkedConnectionId) return; // already a stub leg

    const srcDevice = state.nodes.find((n) => n.id === edge.source);
    const tgtDevice = state.nodes.find((n) => n.id === edge.target);
    if (!srcDevice || !tgtDevice) return;

    const absPos = (n: typeof state.nodes[number]): { x: number; y: number } => {
      let x = n.position.x;
      let y = n.position.y;
      let pid = n.parentId;
      while (pid) {
        const p = state.nodes.find((nn) => nn.id === pid);
        if (!p) break;
        x += p.position.x;
        y += p.position.y;
        pid = p.parentId;
      }
      return { x, y };
    };

    // Resolve the real handle position using the same render-mirroring math the
    // stub-snap logic uses. Falls back to a device-edge approximation only when
    // the handle can't be resolved (unknown port id), which shouldn't happen in
    // practice since the edge already references the handle.
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n] as const));
    const displayDefaults = {
      useShortNames: state.useShortNames,
      wrapDeviceLabels: state.wrapDeviceLabels,
    };
    const handlePosFor = (
      deviceNode: typeof state.nodes[number],
      handleId: string | null | undefined,
    ): { x: number; y: number; side: "left" | "right" } => {
      const positions = getPortAbsolutePositions(deviceNode, nodeMap, displayDefaults);
      const match = positions.find((p) => p.handleId === handleId);
      if (match) return { x: match.absX, y: match.absY, side: match.side };
      // Fallback: device vertical center on the appropriate edge.
      const dPos = absPos(deviceNode);
      const w = (deviceNode.measured?.width as number | undefined) ?? 144;
      const h = (deviceNode.measured?.height as number | undefined) ?? 48;
      const ports = (deviceNode.data as { ports?: Port[] }).ports ?? [];
      const baseId = (handleId ?? "").replace(/-(in|out|rear|front)$/, "");
      const port = ports.find((pp) => pp.id === baseId);
      let side: "left" | "right" = "right";
      if (port) {
        if (port.direction === "input") side = port.flipped ? "right" : "left";
        else if (port.direction === "output") side = port.flipped ? "left" : "right";
        else side = port.flipped ? "right" : "left";
      }
      return { x: side === "right" ? dPos.x + w : dPos.x, y: dPos.y + h / 2, side };
    };

    const srcHandle = handlePosFor(srcDevice, edge.sourceHandle);
    const tgtHandle = handlePosFor(tgtDevice, edge.targetHandle);

    const srcPlace = defaultStubPlacement({ x: srcHandle.x, y: srcHandle.y }, srcHandle.side);
    const tgtPlace = defaultStubPlacement({ x: tgtHandle.x, y: tgtHandle.y }, tgtHandle.side);
    // Round to integer pixels — any sub-pixel from the parent-chain walk would
    // make the edge router round port and stub handles to adjacent integers and
    // produce a 1-px jog at the endpoint. The 14-px box height divided by 2 is
    // an integer already, so this is just defending against deviceAbs drift.
    const srcStubAbs = { x: Math.round(srcPlace.pos.x), y: Math.round(srcPlace.pos.y) };
    const tgtStubAbs = { x: Math.round(tgtPlace.pos.x), y: Math.round(tgtPlace.pos.y) };
    const srcSide = srcPlace.handle;
    const tgtSide = tgtPlace.handle;

    const srcParentId = srcDevice.parentId;
    const tgtParentId = tgtDevice.parentId;
    const rawSrcParentAbs = srcParentId
      ? absPos(state.nodes.find((n) => n.id === srcParentId)!)
      : { x: 0, y: 0 };
    const rawTgtParentAbs = tgtParentId
      ? absPos(state.nodes.find((n) => n.id === tgtParentId)!)
      : { x: 0, y: 0 };
    const srcParentAbs = { x: Math.round(rawSrcParentAbs.x), y: Math.round(rawSrcParentAbs.y) };
    const tgtParentAbs = { x: Math.round(rawTgtParentAbs.x), y: Math.round(rawTgtParentAbs.y) };

    const linkedConnectionId = newLinkedConnectionId();
    const stubNodeIdSrc = `stub-${edge.id}-src`;
    const stubNodeIdTgt = `stub-${edge.id}-tgt`;
    const sigType = edge.data!.signalType;
    // Both tags start in the default stub tag mode — project override, then app
    // preference, then "full" (#377). Stamped here so a later change to either setting
    // leaves these tags alone; "full" stamps nothing, since unset already reads as "full".
    const labelMode = resolveDefaultStubLabelMode(state.defaultStubLabelMode, state.appDefaultStubLabelMode);
    const modeStamp = labelMode !== DEFAULT_STUB_LABEL_MODE ? { labelMode } : {};

    // Don't stamp data.placed yet — the X above assumes STUB_W_EST (80px), but
    // a wide cable label can produce a 200+ px box. tryPlace's overlap-correction
    // pass needs to run once after React Flow measures the real width, especially
    // for left-side stubs whose box extends back toward the device. Y is already
    // correct (computed from the real port handle row), so tryPlace will only
    // ever shift X here, not jump the stub.
    const srcStubNode: SchematicNode = {
      id: stubNodeIdSrc,
      type: "stub-label",
      position: { x: srcStubAbs.x - srcParentAbs.x, y: srcStubAbs.y - srcParentAbs.y },
      ...(srcParentId ? { parentId: srcParentId } : {}),
      zIndex: STUB_LABEL_Z_INDEX, // paint above connection lines (#178)
      data: { signalType: sigType, linkedConnectionId, side: "source", ...modeStamp },
    } as SchematicNode;
    const tgtStubNode: SchematicNode = {
      id: stubNodeIdTgt,
      type: "stub-label",
      position: { x: tgtStubAbs.x - tgtParentAbs.x, y: tgtStubAbs.y - tgtParentAbs.y },
      ...(tgtParentId ? { parentId: tgtParentId } : {}),
      zIndex: STUB_LABEL_Z_INDEX, // paint above connection lines (#178)
      data: { signalType: sigType, linkedConnectionId, side: "target", ...modeStamp },
    } as SchematicNode;

    const baseData = { ...edge.data! };
    delete (baseData as Record<string, unknown>).manualWaypoints;
    delete (baseData as Record<string, unknown>).autoRouteWaypoints;
    // Stubbing a bundled member removes it from the bundle (a stub has no trunk to share).
    const wasBundled = !!(baseData as Record<string, unknown>).bundleId;
    delete (baseData as Record<string, unknown>).bundleId;

    const srcLeg: ConnectionEdge = {
      ...edge,
      id: `${edge.id}-src`,
      source: edge.source,
      sourceHandle: edge.sourceHandle,
      target: stubNodeIdSrc,
      targetHandle: srcSide,
      data: { ...baseData, linkedConnectionId },
    };
    const tgtLegData = { ...baseData, linkedConnectionId } as ConnectionEdge["data"];
    delete (tgtLegData as Record<string, unknown>).cableId;
    delete (tgtLegData as Record<string, unknown>).cableLength;
    delete (tgtLegData as Record<string, unknown>).multicableLabel;
    // Patch hops live on the source-side leg ONLY — duplicating them here would
    // double-book the panel ports and orphan them when the source leg unpatches.
    delete (tgtLegData as Record<string, unknown>).patchHops;
    delete (tgtLegData as Record<string, unknown>).patchSegments;
    // The custom middle label (data.label) is intentionally KEPT on the target
    // leg (#201): each leg carries the same logical connection's custom label so
    // it shows on both halves, between the cable ID and the stub-label box. Cable
    // ID stays source-leg-only (mirrored to the target leg via cableIdMap).
    const tgtLeg: ConnectionEdge = {
      ...edge,
      id: `${edge.id}-tgt`,
      source: stubNodeIdTgt,
      sourceHandle: tgtSide,
      target: edge.target,
      targetHandle: edge.targetHandle,
      data: tgtLegData,
    };

    pushUndo({ nodes: state.nodes, edges: state.edges });
    const newEdges = [...state.edges.filter((e) => e.id !== edgeId), srcLeg, tgtLeg];
    // Removing this member may drop its bundle below 2 — GC dangling membership + bundles.
    const gc = gcBundles(newEdges, state.bundles);
    set({
      // Stubbing a member can dissolve its bundle — drop the now-orphan junction anchors.
      nodes: reconcileBundleJunctions(
        reconcileWaypointNodes([...state.nodes, srcStubNode, tgtStubNode], gc.edges),
        gc.edges,
      ),
      edges: gc.edges,
      bundles: gc.bundles,
    });
    if (wasBundled && !opts?.silentBundleToast) get().addToast(t("Removed from bundle (stubbed)"), "info");
    get().saveToLocalStorage();
  },

  convertEdgesToStubs: (edgeIds) => {
    const state = get();
    const targets = edgeIds.filter((id) => {
      const edge = state.edges.find((e) => e.id === id);
      return !!edge && !edge.data?.linkedConnectionId;
    });
    // Counted before the loop, i.e. connections that were in a bundle when the batch
    // started: stubbing one member can dissolve a 2-member bundle, so by the time the
    // second member is stubbed it no longer reports itself as bundled.
    const unbundled = targets.filter(
      (id) => !!state.edges.find((e) => e.id === id)?.data?.bundleId,
    ).length;
    runAsSingleUndoStep(targets, (id) => get().convertEdgeToStubs(id, { silentBundleToast: true }));
    if (unbundled > 0) {
      get().addToast(
        unbundled === 1
          ? t("Removed from bundle (stubbed)")
          : t("Removed {n} connections from their bundle (stubbed)", { n: unbundled }),
        "info",
      );
    }
  },

  collapseStubsForEdges: (edgeIds) => {
    const state = get();
    // Both legs of one stubbed connection can be selected — collapse each pair once.
    const seen = new Set<string>();
    const targets: string[] = [];
    for (const id of edgeIds) {
      const linkedId = state.edges.find((e) => e.id === id)?.data?.linkedConnectionId;
      if (!linkedId || seen.has(linkedId)) continue;
      seen.add(linkedId);
      targets.push(id);
    }
    runAsSingleUndoStep(targets, (id) => get().collapseStubsForEdge(id));
  },

  collapseStubsForEdge: (edgeId) => {
    const state = get();
    const edge = state.edges.find((e) => e.id === edgeId);
    if (!edge) return;
    const linkedId = edge.data?.linkedConnectionId;
    if (!linkedId) return;

    const linkedEdges = state.edges.filter((e) => e.data?.linkedConnectionId === linkedId);
    if (linkedEdges.length < 2) return;
    const srcLeg = linkedEdges.find((e) => {
      const src = state.nodes.find((n) => n.id === e.source);
      return src?.type !== "stub-label";
    });
    const tgtLeg = linkedEdges.find((e) => {
      const tgt = state.nodes.find((n) => n.id === e.target);
      return tgt?.type !== "stub-label";
    });
    if (!srcLeg || !tgtLeg) return;

    const stubIds = new Set<string>();
    for (const e of linkedEdges) {
      const src = state.nodes.find((n) => n.id === e.source);
      const tgt = state.nodes.find((n) => n.id === e.target);
      if (src?.type === "stub-label") stubIds.add(src.id);
      if (tgt?.type === "stub-label") stubIds.add(tgt.id);
    }

    // Reconstruct a single direct edge. Use srcLeg as the metadata canonical
    // (it's where cableId/label live after migration/conversion).
    const mergedData = { ...srcLeg.data! };
    delete (mergedData as Record<string, unknown>).linkedConnectionId;

    const directId = srcLeg.id.endsWith("-src") ? srcLeg.id.slice(0, -4) : `merged-${srcLeg.id}`;
    const directEdge: ConnectionEdge = {
      ...srcLeg,
      id: directId,
      source: srcLeg.source,
      sourceHandle: srcLeg.sourceHandle,
      target: tgtLeg.target,
      targetHandle: tgtLeg.targetHandle,
      data: mergedData,
    };

    pushUndo({ nodes: state.nodes, edges: state.edges });
    const newEdges = [...state.edges.filter((e) => e.data?.linkedConnectionId !== linkedId), directEdge];
    set({
      nodes: reconcileWaypointNodes(state.nodes.filter((n) => !stubIds.has(n.id)), newEdges),
      edges: newEdges,
    });
    get().saveToLocalStorage();
  },

  batchPatchEdgeData: (changes) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const changeMap = new Map(changes.map((c) => [c.edgeId, c.patch]));
    set({
      edges: state.edges.map((e) => {
        const patch = changeMap.get(e.id);
        if (!patch) return e;
        const merged = { ...e.data!, ...patch };
        for (const k of Object.keys(patch) as (keyof typeof patch)[]) {
          if (patch[k] === undefined) delete (merged as Record<string, unknown>)[k];
        }
        // If the patch can affect the rendered stroke, recompute it.
        const strokeAffectingKeys = ["color", "directAttach", "signalType"] as const;
        const strokeAffected = strokeAffectingKeys.some((k) => k in patch);
        if (strokeAffected) {
          const strokeWidth = merged.directAttach ? 1 : 2;
          return {
            ...e,
            data: merged,
            style: { ...e.style, stroke: resolveEdgeStroke(merged), strokeWidth },
          };
        }
        return { ...e, data: merged };
      }),
    });
    get().saveToLocalStorage();
  },

  addRoutingHandleAt: (edgeId, flowX, flowY) => {
    const state = get();
    const edge = state.edges.find((e) => e.id === edgeId);
    if (!edge) return false;

    const insertion = computeHandleInsertion(
      edge,
      state.routedEdges[edgeId],
      { x: flowX, y: flowY },
      GRID_SIZE,
      state.nodes,
    );
    if (!insertion) return false;

    // patchEdgeData / setManualWaypoints each push their own undo entry; the selection
    // write below must ride along too, so the whole thing is one Ctrl+Z.
    get().runAsSingleUndoStep(() => {
      if (insertion.kind === "stub") {
        get().patchEdgeData(edgeId, { [insertion.field]: insertion.waypoints });
      } else {
        get().setManualWaypoints(edgeId, insertion.waypoints);
      }
      // The handle only renders while its edge is selected — select it, or the user
      // double-clicks and apparently nothing happens.
      set({
        edges: get().edges.map((e) => (!!e.selected === (e.id === edgeId) ? e : { ...e, selected: e.id === edgeId })),
      });
    });
    return true;
  },

  setManualWaypoints: (edgeId, waypoints) => {
    const state = get();
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const newEdges = state.edges.map((e) =>
      e.id === edgeId
        ? { ...e, data: { ...e.data!, manualWaypoints: waypoints, autoRouteWaypoints: undefined } }
        : e,
    );
    set({
      edges: newEdges,
      nodes: reconcileWaypointNodes(state.nodes, newEdges),
    });
    get().saveToLocalStorage();
  },

  clearManualWaypoints: (edgeId) => {
    const state = get();
    const edge = state.edges.find((e) => e.id === edgeId);
    if (!edge) return;

    const hasManual = !!edge.data?.manualWaypoints;

    // If this is a leg of a stubbed connection, "Reset Route" should also re-place its
    // stub labels: clear `placed`/`userMoved` so StubLabelNode.tryPlace re-anchors them
    // to their ports. This is the escape hatch for #182 — a stub frozen out of alignment
    // (e.g. left behind after a device move) previously couldn't be corrected because
    // Reset Route only touched edge waypoints (and bailed entirely when there were none).
    const linkedId = edge.data?.linkedConnectionId;
    const stubIdsToReset = new Set<string>();
    if (linkedId) {
      for (const n of state.nodes) {
        if (n.type !== "stub-label") continue;
        const d = n.data as import("./types").StubLabelData;
        if (d.linkedConnectionId !== linkedId) continue;
        if (d.placed === true || d.userMoved === true) stubIdsToReset.add(n.id);
      }
    }

    if (!hasManual && stubIdsToReset.size === 0) return;

    pushUndo({ nodes: state.nodes, edges: state.edges });

    const newEdges = hasManual
      ? state.edges.map((e) => {
          if (e.id !== edgeId) return e;
          const { manualWaypoints: _mw, ...restData } = e.data!;
          return { ...e, data: restData as ConnectionEdge["data"] };
        })
      : state.edges;

    let newNodes = hasManual ? reconcileWaypointNodes(state.nodes, newEdges) : state.nodes;
    if (stubIdsToReset.size > 0) {
      newNodes = newNodes.map((n) => {
        if (!stubIdsToReset.has(n.id) || n.type !== "stub-label") return n;
        const d = n.data as import("./types").StubLabelData;
        return { ...n, data: { ...d, placed: false, userMoved: false } };
      });
    }

    set({ edges: newEdges, nodes: newNodes });
    get().saveToLocalStorage();
  },

  clearAllManualWaypoints: () => {
    const state = get();
    if (!state.edges.some((e) => e.data?.manualWaypoints?.length)) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const newEdges = state.edges.map((e) => {
      if (!e.data?.manualWaypoints?.length) return e;
      // Strip both the manual route and the auto-route-frozen flag so the edge re-routes fresh.
      const { manualWaypoints: _mw, autoRouteWaypoints: _ar, ...restData } = e.data;
      return { ...e, data: restData as ConnectionEdge["data"] };
    });
    set({
      edges: newEdges,
      nodes: reconcileWaypointNodes(state.nodes, newEdges),
    });
    get().saveToLocalStorage();
  },

  // ── Connection bundling ───────────────────────────────────────────────
  createBundle: (edgeIds) => {
    const state = get();
    const ids = edgeIds.filter((id) => state.edges.some((e) => e.id === id && e.data?.signalType));
    if (ids.length < 2) {
      get().addToast(t("Select at least 2 connections to bundle"), "info");
      return;
    }
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const id = newBundleId();
    const edges = state.edges.map((e) =>
      ids.includes(e.id) ? { ...e, data: { ...e.data!, bundleId: id } } : e,
    );
    // Spawn the bundle's break-in/break-out anchors. The members are already routed, so their
    // waypoint endpoints give the exact pin Ys — the anchors land on the cables, not at the
    // (possibly very tall) device's vertical center.
    const nodes = reconcileBundleJunctions(state.nodes, edges, routedEndpointY(state.routedEdges));
    set({ edges, bundles: { ...state.bundles, [id]: { id } }, nodes });
    get().saveToLocalStorage();
  },
  dissolveBundle: (bundleId) => {
    const state = get();
    if (!state.bundles[bundleId]) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const edges = state.edges.map((e) => {
      if (e.data?.bundleId !== bundleId) return e;
      const { bundleId: _b, ...rest } = e.data!;
      return { ...e, data: rest as ConnectionEdge["data"] };
    });
    const { [bundleId]: _gone, ...bundles } = state.bundles;
    // Drop the dissolved bundle's now-orphan junction anchors.
    const nodes = reconcileBundleJunctions(state.nodes, edges);
    set({ edges, bundles, nodes });
    get().saveToLocalStorage();
  },
  addToBundle: (bundleId, edgeIds) => {
    const state = get();
    if (!state.bundles[bundleId]) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const edges = state.edges.map((e) =>
      edgeIds.includes(e.id) && e.data?.signalType ? { ...e, data: { ...e.data!, bundleId } } : e,
    );
    // Anchors already exist for a live bundle (no-op); reconcile only spawns if somehow missing.
    const nodes = reconcileBundleJunctions(state.nodes, edges, routedEndpointY(state.routedEdges));
    set({ edges, nodes });
    get().saveToLocalStorage();
  },
  removeFromBundle: (edgeIds) => {
    const state = get();
    if (!state.edges.some((e) => edgeIds.includes(e.id) && e.data?.bundleId)) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    const edges = state.edges.map((e) => {
      if (!edgeIds.includes(e.id) || !e.data?.bundleId) return e;
      const { bundleId: _b, ...rest } = e.data!;
      return { ...e, data: rest as ConnectionEdge["data"] };
    });
    // Auto-dissolve any bundle that dropped below 2 members, then drop its orphan anchors.
    const gc = gcBundles(edges, state.bundles);
    const nodes = reconcileBundleJunctions(state.nodes, gc.edges);
    set({ edges: gc.edges, bundles: gc.bundles, nodes });
    get().saveToLocalStorage();
  },
  setBundleMeta: (bundleId, patch) => {
    const state = get();
    if (!state.bundles[bundleId]) return;
    pushUndo({ nodes: state.nodes, edges: state.edges });
    set({ bundles: { ...state.bundles, [bundleId]: { ...state.bundles[bundleId], ...patch } } });
    get().saveToLocalStorage();
  },
  setBundleTrunkWaypoints: (bundleId, trunkWaypoints) =>
    get().setBundleMeta(bundleId, { trunkWaypoints }),

  computeSimpleRoutes: (rfInstance) => {
    // Simple orthogonal L-shapes — no A*, no penalties, instant.
    // Used when autoRoute is off for lag-free editing.
    const state = get();
    const results: Record<string, RoutedEdge> = {};

    // Hidden adapters splice into one connection drawn straight through, exactly as on
    // the A* path — and the hidden set is published from here too, or nothing hides
    // while auto-route is off (#425).
    const splice = spliceHiddenAdapters(state.nodes, state.edges, state.edges, state.hideAdapters, true);

    // Bundle members route along one shared trunk (straight L-gather + trunk + L-fan, no
    // A*). Tally present members per bundle; a bundle is live only with ≥2 members.
    // Tallied over the edges this pass actually draws (hidden adapter runs spliced), the
    // same "present in this pass" rule edgeRouter uses — tallying the raw edge list let a
    // spliced run's bundle-mate wait for a partner that never arrives, and go unrouted.
    const bundleCounts = new Map<string, number>();
    for (const e of splice.edges) {
      const bid = e.data?.bundleId;
      if (bid) bundleCounts.set(bid, (bundleCounts.get(bid) ?? 0) + 1);
    }
    const bundleGroups = new Map<string, BundleEndpoint[]>();

    // Handle resolution has to match the A* router's (edgeRouter.getHandlePositions +
    // resolveHandle + nearestStubHandle) or the same schematic terminates its wires
    // somewhere else the moment auto-route is switched off.
    type Bound = { id?: string | null; x: number; y: number; width: number; height: number };
    /** Heal a stale bare↔directional handle ref. A port that became bidirectional renders
     *  `-in`/`-out`; an edge authored against the bare id would otherwise miss entirely and
     *  the connection would render as nothing at all. */
    const resolveBound = (
      bounds: { source?: Bound[] | null; target?: Bound[] | null } | null | undefined,
      handleId: string | null | undefined,
      role: "source" | "target",
    ): Bound | undefined => {
      if (handleId == null) return undefined;
      const all = [...(bounds?.source ?? []), ...(bounds?.target ?? [])];
      const preferred = role === "source" ? "-out" : "-in";
      const other = role === "source" ? "-in" : "-out";
      return (
        all.find((h) => h.id === handleId) ??
        all.find((h) => h.id === `${handleId}${preferred}`) ??
        all.find((h) => h.id === `${handleId}${other}`) ??
        (/-(in|out)$/.test(handleId)
          ? all.find((h) => h.id === handleId.replace(/-(in|out)$/, ""))
          : undefined)
      );
    };

    for (const edge of splice.edges) {
      const srcInternal = rfInstance.getInternalNode(edge.source);
      const tgtInternal = rfInstance.getInternalNode(edge.target);
      if (!srcInternal || !tgtInternal) continue;

      const srcBounds = srcInternal.internals.handleBounds;
      const tgtBounds = tgtInternal.internals.handleBounds;
      const srcAbs = srcInternal.internals.positionAbsolute;
      const tgtAbs = tgtInternal.internals.positionAbsolute;

      // Find the handle positions
      let srcHandle = resolveBound(srcBounds, edge.sourceHandle, "source");
      let tgtHandle = resolveBound(tgtBounds, edge.targetHandle, "target");
      if (!srcHandle || !tgtHandle) continue;

      // Stub labels: the stored l/r handle is only the creation-time guess, so re-pick the
      // side facing the adjacent route point — otherwise the wire crosses over the label
      // box to reach the stale side. The label's connecting handle is vertically centred
      // by construction (top: 50% of the box), which is exact where the DOM's sub-pixel
      // bounds are not. Toward-X must be the same point edgeRouter's nearestStubHandle
      // uses (first/last path handle when the connection is hand-routed, far handle
      // otherwise) or the two builders pick opposite sides on the same schematic.
      const srcIsStub = srcInternal.type === "stub-label";
      const tgtIsStub = tgtInternal.type === "stub-label";
      const centerXOf = (b: Bound, abs: { x: number }) => abs.x + b.x + b.width / 2;
      const mw = edge.data?.manualWaypoints;
      if (srcIsStub) {
        const side = nearestStubHandleSide(
          srcAbs.x,
          srcInternal.measured?.width ?? STUB_W_EST,
          mw?.length ? mw[0].x : centerXOf(tgtHandle, tgtAbs),
        );
        srcHandle = resolveBound(srcBounds, side, "source") ?? srcHandle;
      }
      if (tgtIsStub) {
        const side = nearestStubHandleSide(
          tgtAbs.x,
          tgtInternal.measured?.width ?? STUB_W_EST,
          mw?.length ? mw[mw.length - 1].x : centerXOf(srcHandle, srcAbs),
        );
        tgtHandle = resolveBound(tgtBounds, side, "target") ?? tgtHandle;
      }
      const handleCenterY = (
        b: Bound, abs: { y: number }, isStub: boolean, measuredH: number | undefined,
      ) => (isStub && (b.id === "l" || b.id === "r")
        ? abs.y + (measuredH ?? STUB_H_EST) / 2
        : abs.y + b.y + b.height / 2);

      const sx = Math.round(srcAbs.x + srcHandle.x + srcHandle.width / 2);
      const sy = Math.round(handleCenterY(srcHandle, srcAbs, srcIsStub, srcInternal.measured?.height));
      const tx = Math.round(tgtAbs.x + tgtHandle.x + tgtHandle.width / 2);
      const ty = Math.round(handleCenterY(tgtHandle, tgtAbs, tgtIsStub, tgtInternal.measured?.height));

      // Bundle members defer to the shared-trunk pass below.
      const bid = edge.data?.bundleId;
      if (bid && (bundleCounts.get(bid) ?? 0) >= 2) {
        let group = bundleGroups.get(bid);
        if (!group) { group = []; bundleGroups.set(bid, group); }
        group.push({
          edgeId: edge.id, srcX: sx, srcY: sy, tgtX: tx, tgtY: ty,
          manualWaypoints: edge.data?.manualWaypoints,
        });
        continue;
      }

      // Use manual waypoints if present (frozen from A* or user-placed), otherwise L-shape
      let simplified: { x: number; y: number }[];
      const manualWp = edge.data?.manualWaypoints;
      if (manualWp && manualWp.length > 0) {
        const raw = [{ x: sx, y: sy }, ...manualWp, { x: tx, y: ty }];
        simplified = simplifyWaypoints(orthogonalize(raw));
      } else if (Math.abs(sy - ty) < 2) {
        simplified = [{ x: sx, y: sy }, { x: tx, y: ty }];
      } else {
        const midX = Math.round((sx + tx) / 2);
        simplified = [
          { x: sx, y: sy },
          { x: midX, y: sy },
          { x: midX, y: ty },
          { x: tx, y: ty },
        ];
      }

      const svgPath = waypointsToSvgPath(simplified);

      const midPt = simplified[Math.floor(simplified.length / 2)];
      results[edge.id] = {
        edgeId: edge.id,
        svgPath,
        waypoints: simplified,
        segments: extractSegments(simplified),
        labelX: midPt.x,
        labelY: midPt.y,
        turns: "simple",
        crossingPoints: [],
      };
    }

    // Shared-trunk pass for bundles: straight L-gather → trunk → L-fan per member, plus
    // one synthetic `bundle:<id>` trunk route for the overlay layer.
    for (const [bid, members] of bundleGroups) {
      if (members.length < 2) continue;
      const meta = state.bundles[bid];
      // Break-in / break-out points: a user trunk override wins; otherwise the bundle's junction
      // nodes are authoritative (matches the A* path in edgeRouter); fall back to computeBundleTrunk.
      const { in: jin, out: jout } = bundleJunctionsFor(state.nodes, bid);
      let entry: { x: number; y: number }, exit: { x: number; y: number }, trunk: { x: number; y: number }[];
      if (meta?.trunkWaypoints && meta.trunkWaypoints.length >= 2) {
        entry = meta.trunkWaypoints[0];
        exit = meta.trunkWaypoints[meta.trunkWaypoints.length - 1];
        trunk = meta.trunkWaypoints;
      } else {
        const bt = computeBundleTrunk(members);
        entry = jin ? jin.position : bt.entry;
        exit = jout ? jout.position : bt.exit;
        trunk = [entry, exit];
      }
      for (const m of members) {
        // Comb shape, matching the A* router: gather horizontal at the port row with the
        // vertical AT the break-in column, and — critically — fan vertical AT the break-out
        // column before the horizontal into the target. (Plain orthogonalize bends
        // horizontal-first, which ran every member along the trunk row and dropped a shared
        // vertical pressed against the target device — members flattened into one
        // unselectable stack.) User waypoints on a member shape its gather/fan legs.
        const { gather, fan } = splitMemberWaypoints(m.manualWaypoints, entry, exit);
        const pre = gather.length
          ? [{ x: m.srcX, y: m.srcY }, ...gather, entry]
          : [{ x: m.srcX, y: m.srcY }, { x: entry.x, y: m.srcY }, entry];
        const post = fan.length
          ? [exit, ...fan, { x: m.tgtX, y: m.tgtY }]
          : [exit, { x: exit.x, y: m.tgtY }, { x: m.tgtX, y: m.tgtY }];
        const wp = simplifyWaypoints(orthogonalize([
          ...pre,
          ...trunk.slice(1, -1), // user-shaped trunk interior (empty for the default straight trunk)
          ...post,
        ]));
        const midPt = wp[Math.floor(wp.length / 2)];
        results[m.edgeId] = {
          edgeId: m.edgeId, svgPath: waypointsToSvgPath(wp), waypoints: wp,
          segments: extractSegments(wp), labelX: midPt.x, labelY: midPt.y,
          turns: "bundle", crossingPoints: [],
        };
      }
      const trunkWp = simplifyWaypoints(orthogonalize(trunk.map((p) => ({ x: p.x, y: p.y }))));
      const tMid = trunkWp[Math.floor(trunkWp.length / 2)] ?? entry;
      results[`bundle:${bid}`] = {
        edgeId: `bundle:${bid}`, svgPath: waypointsToSvgPath(trunkWp), waypoints: trunkWp,
        segments: extractSegments(trunkWp), labelX: tMid.x, labelY: tMid.y,
        turns: "trunk", crossingPoints: [],
      };
    }

    // Map virtual edge routes (hidden adapters) back to their primary real edge IDs —
    // the same remap applyRoutingResult does for the A* result.
    for (const [virtualId, mapping] of splice.virtualEdgeSources) {
      const route = results[virtualId];
      if (route) {
        results[mapping.primaryEdgeId] = { ...route, edgeId: mapping.primaryEdgeId };
        delete results[virtualId];
      }
    }

    // Detect crossings so line hops render in manual mode too.
    const stubbedIds = new Set(state.edges.filter((e) => e.data?.stubbed).map((e) => e.id));
    const entries = Object.values(results).filter((r) => !stubbedIds.has(r.edgeId) && !r.edgeId.startsWith("bundle:"));
    const segCount = entries.reduce((n, r) => n + r.segments.length, 0);
    const overBudget = entries.length > 400 || segCount * segCount > 250_000;
    if (!overBudget) {
      const arcMap = new Map<string, CrossingPoint[]>();
      const gapMap = new Map<string, CrossingPoint[]>();
      for (const r of entries) {
        arcMap.set(r.edgeId, []);
        gapMap.set(r.edgeId, []);
      }
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const a = entries[i];
          const b = entries[j];
          for (const sa of a.segments) {
            for (const sb of b.segments) {
              if (segmentsCross(sa, sb)) {
                const h = sa.axis === "h" ? sa : sb;
                const v = sa.axis === "v" ? sa : sb;
                const pt: CrossingPoint = { x: v.x1, y: h.y1 };
                if (sa.axis === "h") {
                  arcMap.get(a.edgeId)!.push(pt);
                  gapMap.get(b.edgeId)!.push(pt);
                } else {
                  arcMap.get(b.edgeId)!.push(pt);
                  gapMap.get(a.edgeId)!.push(pt);
                }
              }
            }
          }
        }
      }
      for (const r of entries) {
        const arcs = arcMap.get(r.edgeId)!;
        const gaps = gapMap.get(r.edgeId)!;
        if (arcs.length || gaps.length) {
          r.crossingPoints = [...arcs, ...gaps];
          r.svgPathWithHops = waypointsToSvgPathWithHops(r.waypoints, arcs, gaps);
        }
      }
    }

    const syncedNodes = syncHiddenAdapterStyles(state.nodes, splice.hiddenAdapterNodeIds);
    set({
      routedEdges: results,
      ...(syncedNodes !== state.nodes ? { nodes: syncedNodes } : {}),
      hiddenAdapterNodeIds: splice.hiddenAdapterNodeIds,
      hiddenVirtualEdgeIds: splice.hiddenVirtualEdgeIds,
      virtualEdgeGradients: splice.virtualEdgeGradients,
    });
  },

  recomputeRoutes: (rfInstance) => {
    const state = get();
    const hiddenSet = state.hiddenSignalTypes ? new Set(state.hiddenSignalTypes.split(",")) : null;
    let visibleEdges = hiddenSet
      ? state.edges.filter((e) => !hiddenSet.has(e.data?.signalType ?? ""))
      : state.edges;

    // --- Adapter visibility: compute hidden adapters and virtual edges ---
    const splice = spliceHiddenAdapters(state.nodes, state.edges, visibleEdges, state.hideAdapters);
    const { hiddenAdapterNodeIds, hiddenVirtualEdgeIds, virtualEdgeGradients, virtualEdgeSources } = splice;
    visibleEdges = splice.edges;

    // Exclude hidden adapters AND off-canvas devices (virtual patch panels) from
    // obstacle computation — neither is rendered, so neither should block routes.
    const offCanvasIds = new Set(
      state.nodes
        .filter((n) => n.type === "device" && (n.data as DeviceData).offCanvas)
        .map((n) => n.id),
    );
    const routingNodes = (hiddenAdapterNodeIds.size > 0 || offCanvasIds.size > 0)
      ? state.nodes.filter((n) => !hiddenAdapterNodeIds.has(n.id) && !offCanvasIds.has(n.id))
      : state.nodes;

    // Hand the heavy A* off to the routing worker. Build the DOM-derived handle snapshot here
    // (needs rfInstance), tag the request with a monotonic seq, stash the main-thread-only context
    // (virtual-edge remap + adapter visibility) for the matching apply step, and post. The result
    // is applied asynchronously by applyRoutingResult; stale/superseded seqs are discarded there.
    if (!routingHandlerRegistered) {
      setRoutingResultHandler(applyRoutingResult);
      routingHandlerRegistered = true;
    }
    const handles = buildHandleSnapshot(routingNodes, rfInstance);

    // Stub↔port colinearity heal: a stub handle a few px off its partner port's TRUE
    // (DOM-measured) row kinks the wire at the label. This is the only place port truth
    // exists. Corrections change nodeDigest, which re-fires routing with aligned stubs;
    // idempotent (healed stubs fall inside the dead-band next pass).
    const healedStubNodes = healStubPortAlignment(state.nodes, state.edges, handles);
    if (healedStubNodes) {
      set({ nodes: healedStubNodes });
      return;
    }

    routeSeq += 1;
    pendingRouteCtx = {
      seq: routeSeq,
      virtualEdgeSources,
      hiddenAdapterNodeIds,
      hiddenVirtualEdgeIds,
      virtualEdgeGradients,
    };
    requestRoutes({
      seq: routeSeq,
      nodes: routingNodes,
      edges: visibleEdges,
      handles,
      bundles: state.bundles,
      debug: state.debugEdges,
      routingParams: (globalThis as Record<string, unknown>).__routingParams as Record<string, number> | undefined,
    });
  },

  cancelRouting: () => {
    // Stop the running portfolio in the worker pool (#207). Drop the pending apply context so any
    // straggler result is discarded, then clear the indicator. Auto-route stays ON: we abort only
    // THIS pass; the last committed routedEdges (a complete, consistent map) is kept as-is, and a
    // later edit re-fires routing normally.
    if (!get().isRouting) return;
    cancelRoutingClient();
    pendingRouteCtx = null;
    set({ isRouting: false });
  },

  toggleAutoRoute: () => {
    const state = get();
    if (state.autoRouteConfirmPending) return; // Dialog already open

    if (state.autoRoute) {
      // Toggling OFF — check if we need to show the confirmation dialog
      const stash = state._edgeWaypointStash;
      if (!stash) {
        // No stash (file opened with auto-route ON) — just freeze routes, no dialog
        pushUndo({ nodes: state.nodes, edges: state.edges, autoRoute: state.autoRoute });
        get().confirmAutoRouteOff(true);
        return;
      }
      const pref = localStorage.getItem("easyschematic-autoroute-pref");
      if (pref === "keep") {
        pushUndo({ nodes: state.nodes, edges: state.edges, autoRoute: state.autoRoute });
        get().confirmAutoRouteOff(true);
      } else if (pref === "revert") {
        pushUndo({ nodes: state.nodes, edges: state.edges, autoRoute: state.autoRoute });
        get().confirmAutoRouteOff(false);
      } else {
        // "ask" (default) — show dialog, don't push undo yet
        set({ autoRouteConfirmPending: true });
      }
    } else {
      // Toggling ON — stash current waypoint state, then clear auto-generated waypoints
      pushUndo({ nodes: state.nodes, edges: state.edges, autoRoute: state.autoRoute });
      const stash: Record<string, { manualWaypoints: { x: number; y: number }[]; autoRouteWaypoints?: boolean } | null> = {};
      for (const e of state.edges) {
        stash[e.id] = e.data?.manualWaypoints?.length
          ? { manualWaypoints: e.data.manualWaypoints, autoRouteWaypoints: e.data.autoRouteWaypoints }
          : null;
      }
      const updatedEdges = state.edges.map((e) => {
        if (!e.data?.autoRouteWaypoints) return e;
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { manualWaypoints, autoRouteWaypoints, ...restData } = e.data;
        return { ...e, data: restData };
      }) as typeof state.edges;
      set({
        autoRoute: true,
        edges: updatedEdges,
        nodes: reconcileWaypointNodes(state.nodes, updatedEdges),
        _edgeWaypointStash: stash,
      });
    }
  },

  confirmAutoRouteOff: (preserve) => {
    const state = get();
    // Push undo if called from dialog (pending = true means undo wasn't pushed yet)
    if (state.autoRouteConfirmPending) {
      pushUndo({ nodes: state.nodes, edges: state.edges, autoRoute: true });
    }

    if (preserve) {
      // Keep A* routes — freeze as manual waypoints
      const updatedEdges = state.edges.map((e) => {
        const route = state.routedEdges[e.id];
        if (!route || route.waypoints.length <= 2) return e;
        if (e.data?.manualWaypoints?.length && !e.data.autoRouteWaypoints) return e;
        const interior = route.waypoints.slice(1, -1);
        if (interior.length === 0) return e;
        return {
          ...e,
          data: { ...e.data!, manualWaypoints: interior, autoRouteWaypoints: true },
        };
      }) as typeof state.edges;
      set({
        autoRoute: false,
        edges: updatedEdges,
        nodes: reconcileWaypointNodes(state.nodes, updatedEdges),
        _edgeWaypointStash: null,
        autoRouteConfirmPending: false,
      });
    } else {
      // Restore previous — use stash
      const stash = state._edgeWaypointStash;
      const updatedEdges = state.edges.map((e) => {
        if (stash && e.id in stash) {
          const saved = stash[e.id];
          if (saved === null) {
            if (!e.data) return e;
            const { manualWaypoints: _, autoRouteWaypoints: _a, ...restData } = e.data;
            return { ...e, data: restData as typeof e.data };
          }
          return { ...e, data: { ...e.data!, manualWaypoints: saved.manualWaypoints, autoRouteWaypoints: saved.autoRouteWaypoints } };
        }
        // Edge not in stash — freeze A* route
        const route = state.routedEdges[e.id];
        if (!route || route.waypoints.length <= 2) return e;
        if (e.data?.manualWaypoints?.length && !e.data.autoRouteWaypoints) return e;
        const interior = route.waypoints.slice(1, -1);
        if (interior.length === 0) return e;
        return {
          ...e,
          data: { ...e.data!, manualWaypoints: interior, autoRouteWaypoints: true },
        };
      }) as typeof state.edges;
      set({
        autoRoute: false,
        edges: updatedEdges,
        nodes: reconcileWaypointNodes(state.nodes, updatedEdges),
        _edgeWaypointStash: null,
        autoRouteConfirmPending: false,
        routedEdges: {},
      });
    }
  },

  cancelAutoRouteOff: () => {
    set({ autoRouteConfirmPending: false });
  },

  toggleDebugEdges: () => {
    set((s) => ({ debugEdges: !s.debugEdges }));
  },
  bumpRoutingParams: () => {
    set((s) => ({ routingParamVersion: s.routingParamVersion + 1 }));
  },

  setResizeGuides: (guides) => {
    set({ resizeGuides: guides });
  },
}));

// ── Live line sync ─────────────────────────────────────────────────────
// A speaker rewired to another amplifier channel on the schematic moves to that channel's
// line on every loudspeaker plan at once — no button to press. Only symbols on lines that
// are bound to a channel follow; hand-numbered lines stay as they are. Part of the wiring
// edit itself, so it adds no undo step (undoing the wiring undoes the move too).
let lastWiringSignature: string | null = null;
useSchematicStore.subscribe((state, prev) => {
  if (state.nodes === prev.nodes && state.edges === prev.edges) return;
  try {
    followSchematicWiring(state);
  } catch (err) {
    // A convenience must never take a store update down with it.
    console.warn("[floorplan] live line sync skipped:", err);
  }
});

function followSchematicWiring(state: SchematicState) {
  const signature = wiringSignature(state.nodes, state.edges);
  if (signature === lastWiringSignature) return;
  const first = lastWiringSignature === null;
  lastWiringSignature = signature;
  if (first) return; // the initial state is a baseline, not a change
  const lookup = loadSpecLookup(state);
  let changed = false;
  const pages = state.pages.map((p) => {
    if (p.type !== "floorplan" || !(p.lines ?? []).some((l) => l.ampNodeId)) return p;
    const res = syncLinesFromSchematic(p, state.nodes, state.edges, lookup, { live: true });
    if (res.relabeledCount === 0 && res.addedLineNos.length === 0) return p;
    changed = true;
    return { ...p, lines: res.lines, symbols: res.symbols };
  });
  if (!changed) return;
  useSchematicStore.setState({ pages });
  useSchematicStore.getState().saveToLocalStorage();
}

// ── FACE: VLAN pre-assignment and VLAN numbers (SPEC-netzwerk-vlan.md, B) ──────────────
// A device placed or a port connected — by any path: canvas, floor plan, paste, Claude —
// gets its VLAN while the table is in use and the port has none yet; and every port shows
// the number of the VLAN its key names, whatever changed the table. Part of the action
// itself, so it adds no undo step. A load (documentTypes replaced) is not a placement.
useSchematicStore.subscribe((state, prev) => {
  if (state.nodes === prev.nodes && state.edges === prev.edges && state.netzwerk === prev.netzwerk) return;
  if (state.documentTypes !== prev.documentTypes || state.loadSeq !== prev.loadSeq) return;
  try {
    netzwerkNachfuehren(state, prev);
  } catch (err) {
    console.warn("[netzwerk] VLAN follow-up skipped:", err);
  }
});

/** The network block of a saved file: the editor's, plus the export for Odoo (SPEC I). */
function mitExport(state: Pick<SchematicState, "nodes" | "edges" | "pages" | "netzwerk">): NetzwerkEinstellungen {
  const ex = netzwerkExport(state.nodes, state.edges, state.pages, state.netzwerk);
  return ex ? { ...state.netzwerk, export: ex } : state.netzwerk;
}

/** What of the edges the switch automatic depends on — not waypoints, which change on every drag. */
let letzteKantenSignatur = "";
function kantenSignatur(edges: ConnectionEdge[]): string {
  return edges.map((e) => `${e.id}|${e.source}|${e.sourceHandle ?? ""}|${e.target}|${e.targetHandle ?? ""}|${e.data?.linkedConnectionId ?? ""}|${(e.data?.patchHops ?? []).map((h) => `${h.panelNodeId}:${h.portId}`).join(",")}`).join(";");
}

function geraeteDatenGeaendert(prev: SchematicNode[], next: SchematicNode[]): boolean {
  if (prev === next) return false;
  if (prev.length !== next.length) return true;
  for (let i = 0; i < next.length; i++) if (next[i].data !== prev[i].data) return true;
  return false;
}

function netzwerkNachfuehren(state: SchematicState, prev: SchematicState) {
  let nodes = state.nodes;
  let netz = state.netzwerk;
  if (netzwerkAktiv(netz)) {
    const nur = new Set<string>();
    if (state.nodes !== prev.nodes && state.nodes.length > 0) {
      const vorher = new Map(prev.nodes.map((n) => [n.id, n]));
      for (const n of state.nodes) {
        if (n.type !== "device") continue;
        const alt = vorher.get(n.id);
        if (!alt) nur.add(n.id);
        else if (alt.data !== n.data && alt.type === "device") {
          // Ports added to a device already placed (device editor, slot cards).
          const altePorts = new Set((alt.data as DeviceData).ports.map((p) => p.id));
          for (const p of (n.data as DeviceData).ports) if (!altePorts.has(p.id)) nur.add(`${n.id}:${p.id}`);
        }
      }
    }
    if (state.edges !== prev.edges) {
      const vorher = new Set(prev.edges.map((e) => e.id));
      const byId = new Map(state.nodes.map((n) => [n.id, n]));
      for (const e of state.edges) {
        if (vorher.has(e.id)) continue;
        for (const [id, handle] of [[e.source, e.sourceHandle], [e.target, e.targetHandle]] as const) {
          const n = byId.get(id);
          if (n?.type !== "device" || !handle) continue;
          const port = findPortByHandle(n.data as DeviceData, handle);
          if (port) nur.add(`${id}:${port.id}`);
        }
      }
    }
    if (nur.size > 0) {
      const r = vorbelegen(nodes, netz, nur);
      nodes = r.nodes;
      netz = r.netz;
    }
  }
  const datenGeaendert = geraeteDatenGeaendert(prev.nodes, nodes);
  if (netz !== prev.netzwerk || datenGeaendert) {
    const r = vlanNummernAbgleichen(nodes, netz);
    nodes = r.nodes;
    netz = r.netz;
  }
  // Switch ports follow the cabling and the VLANs (SPEC-netzwerk-vlan.md, C).
  const signatur = state.edges === prev.edges ? letzteKantenSignatur : kantenSignatur(state.edges);
  if (signatur !== letzteKantenSignatur || netz !== prev.netzwerk || datenGeaendert || nodes !== state.nodes) {
    letzteKantenSignatur = signatur;
    nodes = switchPortsAbleiten(nodes, state.edges, netz).nodes;
  }
  if (nodes === state.nodes && netz === state.netzwerk) return;
  // No save of its own: this runs inside the set() of the action that caused it, and that
  // action saves afterwards — with these changes in. Saving here would also write half-done
  // states of callers that set several things in a row.
  useSchematicStore.setState({ nodes, netzwerk: netz });
}

/** Re-read the custom device library (templates + groups/order) from localStorage. */
export function reloadCustomTemplatesFromStorage(): void {
  const customTemplates = loadCustomTemplates();
  const meta = loadCustomTemplateMeta(customTemplates);
  useSchematicStore.setState({
    libraryMeta: loadLibraryMeta(),
    customTemplates,
    customTemplateGroups: meta.groups,
    customTemplateOrder: meta.order,
    customTemplateGroupAssignments: meta.groupAssignments,
  });
}

// The open file's own types are the type registry's `document` layer: every load path sets
// `documentTypes`, and this keeps the registry in step (synchronously, before the render).
useSchematicStore.subscribe((s, prev) => {
  if (s.documentTypes !== prev.documentTypes) registerTypes("document", s.documentTypes);
});

// Keep every open tab's device library in step with the shared localStorage (#251). The
// "storage" event fires in the OTHER tabs of this origin whenever one tab writes a key. A
// page restored from the back/forward cache missed any events while frozen, so it re-reads.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === TEMPLATES_KEY || e.key === TEMPLATE_META_KEY || e.key === LIBRARY_META_KEY) reloadCustomTemplatesFromStorage();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) reloadCustomTemplatesFromStorage();
  });
}
