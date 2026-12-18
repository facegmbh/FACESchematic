/**
 * In-app side of the EasySchematic MCP bridge (Beta).
 *
 * A small WebSocket *client* that connects to the standalone MCP server
 * (`mcp-server/`) running on localhost. It receives tool commands from Claude
 * and executes each by calling the EXISTING store actions — so undo, autosave,
 * validation and auto-routing all keep working unchanged. It never opens a
 * listening socket and only connects when the user turns on the Beta setting and
 * supplies the pairing token.
 *
 * Security: the connection is gated by a pairing token (sent in the handshake)
 * and the server additionally checks the request Origin. Both must pass before
 * any command runs.
 *
 * FACE: a second way in, `relayBridge`, reaches the same handlers through the FACE backend
 * (long polling under /face/bridge, SPEC-cloud-bridge.md) so Claude can work here via the
 * Odoo connector, with nothing installed. Both ways run commands through `runCommand`.
 */
import { kabelInTrasse, kabelLaenge, kabelPunkte, kabelZeilen, trasseLaengeM } from "./floorplanCables";
import { netzPruefung } from "./netzPruefung";
import { kabelKontextJetzt } from "./floorplanCableContext";
import { alleSteigepunkte, geschossAusName, steigepunktBereich } from "./steigepunkte";
import { raumAn, raumFlaecheM2 } from "./raeume";
import { raeumeErkennenImPlan } from "./raumErkennenAktion";
import { alleAbgaenge } from "./verteiler/model";
import { verteilerHandlers } from "./mcpVerteiler";
import type { FloorplanCable, FloorplanRoom, FloorplanTrasse, KabelVerlegung, VerteilerPage } from "./types";
import { useEffect } from "react";
import type { Connection } from "@xyflow/react";
import { useSchematicStore, loadSpecLookup, speakerDeviceLookup } from "./store";
import { resolveSimulationPage, simulationPagesOf } from "./simulationPlan";
import { planSplKey } from "./speakerPlacement";
import { loadSpeakerAcoustics, type AcousticsBrand } from "./speakerAcousticsData";
import { simulationSummary } from "./simulationSummary";
import { DEFAULT_SPL_MAP } from "./types";
import { checkLayout } from "./layoutCheck";
import { arrangeRoom, arrangeRooms, fitRoomSize, roomMargin } from "./layoutArrange";
import { choosePortSides } from "./portSides";
import { renumberPorts } from "./renumberPorts";
import { straightenLines, STRAIGHTEN_MAX_SHIFT } from "./straightenLines";
import { beforeClaudeChange } from "./drawingVersions";
import { blobToBase64, captureSchematicPng, renderBounds, renderPixelRatio } from "./renderSchematic";
import { GRID_SIZE } from "./gridConstants";
import { faceApi, FaceApiError, FACE_BACKEND, useFaceSession, loadFaceSession } from "./faceBackend";
import {
  getTabId,
  isChangedSinceOdooSave,
  openOdooDrawing,
  saveOdooDrawing,
  createOdooDrawing,
  useOdooPresence,
  StaleError,
  LockedError,
} from "./faceDrawings";
import { getPortAbsolutePositions } from "./snapUtils";
import { syncDeviceWithTemplate } from "./templateSync";
import { fixedDetectionOf, fixesRange, matchesDetection } from "./coverageLock";
import { getBundledTemplates, getTemplateById, getCardsByFamily, fetchTemplates, getKnownLibraryTemplates } from "./templateApi";
import { parseTemplateInput } from "./mcp/templateValidation";
import { createTemplateForClaude, updateTemplateForClaude, claudeWritesToOdoo, isCentral, type StoredIn } from "./centralLibrary";
import { inferRackForm, inferRackHeightU } from "./rackUtils";
import { exclusiveConflictMessage, newExclusiveConflicts } from "./exclusivePorts";
import {
  DEFAULT_BRIDGE_PORT,
  PROTOCOL_VERSION,
  MAX_BATCH_ITEMS,
  type CommandType,
  type OpenOdooDrawingParams,
  type SaveOdooDrawingParams,
  type NewOdooDrawingParams,
  type CheckLayoutParams,
  type AddRackToRoomParams,
  type ArrangeRoomParams,
  type FitRoomParams,
  type RenameRoomParams,
  type DissolveRoomParams,
  type RenderSchematicParams,
  type ChoosePortSidesParams,
  type SetConnectionPathParams,
  type RenumberPortsParams,
  type StraightenLinesParams,
  type ArrangeRoomsParams,
  type RouteConnectionsParams,
  type BridgeServerMessage,
  type AddDeviceParams,
  type AddDevicesParams,
  type SetDevicePropertyParams,
  type ConnectDevicesParams,
  type ConnectDevicesBatchParams,
  type GetDeviceParams,
  type SearchTemplatesParams,
  type GetDeviceTemplateParams,
  type DeleteDeviceParams,
  type MoveDeviceParams,
  type DeleteConnectionParams,
  type CreateRoomParams,
  type PlaceDeviceInRoomParams,
  type AddNoteParams,
  type ListSlotCardsParams,
  type InstallCardParams,
  type RemoveCardParams,
  type CreateRackParams,
  type PlaceDeviceInRackParams,
  type RemoveDeviceFromRackParams,
  type UpdateNoteParams,
  type DeleteNoteParams,
  type InstallCardBatchParams,
  type PlaceDeviceInRackBatchParams,
  type PortFace,
  type CreateFloorplanParams,
  type UpdateFloorplanParams,
  type AddFloorplanGroupParams,
  type UpdateFloorplanGroupParams,
  type SearchPlanSymbolsParams,
  type PlaceFloorplanSymbolsParams,
  type FloorplanSymbolSpec,
  type UpdateFloorplanSymbolParams,
  type RemoveFloorplanSymbolParams,
  type SetFloorplanLegendParams,
  type SetFloorplanDrawingBlockParams,
  type AddFloorplanRevisionParams,
  type AddFloorplanNotesParams,
  type AddFloorplanStructuresParams,
  type UpdateDevicesFromTemplateParams,
  type FloorplanStructureSpec,
  type UpdateFloorplanStructureParams,
  type RemoveFloorplanStructureParams,
  type AddFloorplanCablesParams,
  type FloorplanCableSpec,
  type UpdateFloorplanCableParams,
  type RemoveFloorplanCableParams,
  type SetFloorplanStoreyParams,
  type SetFloorplanRiserParams,
  type RemoveFloorplanRiserParams,
  type SetFloorplanRoomParams,
  type RemoveFloorplanRoomParams,
  type FloorplanNoteSpec,
  type UpdateFloorplanNoteParams,
  type DeleteFloorplanNoteParams,
  type SetFloorplanMasksParams,
  type SetFloorplanCoverageParams,
  type RemoveFloorplanCoverageParams,
  type SetFloorplanDisplayParams,
  type RemoveFloorplanDisplayParams,
  type FloorplanMaskSpec,
  type FloorplanPageRef,
  type UpdateFloorplanLineParams,
  type SpeakerLoadReportParams,
  SPEAKER_LINE_MODES_WIRE,
  FLOORPLAN_SHAPES,
  FLOORPLAN_LABEL_POSITIONS,
  COVERAGE_SHAPES_WIRE,
  DORI_LEVELS_WIRE,
  VIEWING_TASKS_WIRE,
} from "./mcp/protocol";
import {
  classifyDeviceProperties,
  resolveHandleFromCandidates,
  validatePosition,
  validateRoomSize,
  planConnectionRemoval,
  runBatch,
  noteTextToHtml,
  noteHtmlToText,
  validateCardForSlot,
  validateUPosition,
  validateRackFace,
  validateRackSpec,
  validateRealPosition,
  validateHexColor,
  validateScaleDenominator,
  requireText,
} from "./mcp/validation";
import { DEFAULT_TRUSS_TYPE, FLOORPLAN_STRUCTURE_KINDS, TRUSS_TYPES } from "./types";
import { structureLengthM, structureWidthMm, trussTypeOf } from "./floorplanStructures";
import type {
  DeviceData,
  DeviceTemplate,
  FloorplanCoverage,
  FloorplanProjection,
  FloorplanDrawingBlock,
  FloorplanDrawingField,
  FloorplanPage,
  FloorplanRevision,
  FloorplanStructure,
  FloorplanSymbol,
  FloorplanSymbolGroup,
  FloorplanSymbolShape,
  InstalledSlot,
  Port,
  RackData,
  RackDevicePlacement,
  RackElevationPage,
  RoomData,
  SchematicNode,
} from "./types";
import { PAPER_SIZES } from "./printConfig";
import {
  categoryLibrary,
  findSymbolLibraryEntry,
  loadSymbolLibrary,
  searchSymbolLibrary,
  SYMBOL_LIBRARIES,
  symbolLibraryCategories,
  symbolLibraryInstalled,
  symbolLibraryName,
  symbolLibraryOf,
} from "./symbolLibrary";
import { eigenesZeichen, istGeraetesymbol, WEISSER_GRUND, zeichenGesperrt } from "./planZeichen";
import { defaultDisplayFor, pictureSize, resizeSurface, resolveProjection } from "./projection";
import { AUDIENCE_MIN_SIDE_M, DEFAULT_VIEWING, audienceInFront, viewingOnSheet } from "./projectionViewing";
import {
  coverageLabelOf,
  defaultCoverage,
  footprintSidesMm,
  defaultCoverageForDevice,
  COVERAGE_MIN_RANGE_M,
  COVERAGE_MAX_RANGE_M,
  DEFAULT_COVERAGE_ASPECT_RATIO,
  DEFAULT_COVERAGE_WIDTH_M,
  DEFAULT_DORI_LEVEL,
  drawingAreaMm,
  effectiveRangeM,
  formatPlanDate,
  legendDescriptionFor,
  legendShowsCompany,
  planSymbolFor,
  labelPlacementFor,
  formatSymbolLabel,
  effectiveLabelTemplate,
  numberingForDevice,
  coverageRotationDeg,
  nextDrawingFieldId,
  nextRevisionIndex,
  paperMmToRealMm,
  realMmToPaperMm,
  sheetSizeMm,
} from "./floorplan";
import { amplifiersOnSchematic, channelShortLabel, computeAmplifierLoads, computeLineLoads, planLines, resolveLine, speakerLevelOutputs, type LineLoadRow } from "./speakerLines";
import { LINE_MODE_LABELS, LOAD_LIMITER_LABELS, type AmplifierLoadResult, type ChannelLoadResult } from "./speakerLoad";
import type { FloorplanLine, SpeakerLineMode } from "./types";

export type BridgeStatus = "off" | "connecting" | "connected" | "error";

/** Raised inside a command handler to return ok:false with a readable message. */
class CommandError extends Error {}

// ── Device templates for Claude (SPEC-device-template.md) ───────────────────────

const templateKeyOf = (t: DeviceTemplate) => t.id ?? t.deviceType;

/** Maker + model, the way two people would write the same device. */
const modelKey = (t: { manufacturer?: unknown; modelNumber?: unknown }) => {
  const maker = typeof t.manufacturer === "string" ? t.manufacturer.trim().toLowerCase() : "";
  const model = typeof t.modelNumber === "string" ? t.modelNumber.trim().toLowerCase() : "";
  return maker && model ? `${maker}|${model}` : null;
};

/** Every template Claude can know without the network: own devices first, then the library. */
function knownTemplates(): DeviceTemplate[] {
  const own = st().customTemplates;
  const ownKeys = new Set(own.map(templateKeyOf));
  return [...own, ...getKnownLibraryTemplates().filter((t) => !ownKeys.has(templateKeyOf(t)))];
}

function findKnownTemplate(templateId: unknown): DeviceTemplate | undefined {
  if (typeof templateId !== "string" || !templateId) throw new CommandError("templateId is required. Use search_templates first.");
  return knownTemplates().find((t) => templateKeyOf(t) === templateId);
}

function productIdParam(value: unknown, allowNull: boolean): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null && allowNull) return null;
  if (Number.isInteger(value) && (value as number) > 0) return value as number;
  throw new CommandError(`productId must be an Odoo product id${allowNull ? " or null" : ""}.`);
}

function templatePortSummary(template: DeviceTemplate) {
  return template.ports.map((p) => ({ id: p.id, label: p.label, signalType: p.signalType, direction: p.direction }));
}

/** Whether a template port is wired on any device of that template in the open drawing. */
function portsWiredInDrawing(templateId: string, templatePortIds: string[]): boolean {
  if (!templatePortIds.length) return false;
  const wanted = new Set(templatePortIds);
  const wiredPorts = new Set<string>();
  for (const node of st().nodes) {
    if (node.type !== "device" || (node.data as DeviceData).templateId !== templateId) continue;
    for (const port of (node.data as DeviceData).ports) {
      if (port.templatePortId && wanted.has(port.templatePortId)) wiredPorts.add(`${node.id} ${port.id}`);
    }
  }
  const base = (handle: string | null | undefined) => (handle ?? "").replace(/-(in|out|rear|front)$/, "");
  return st().edges.some(
    (e) => wiredPorts.has(`${e.source} ${base(e.sourceHandle)}`) || wiredPorts.has(`${e.target} ${base(e.targetHandle)}`),
  );
}

/** Odoo's sentence (conflict, refusal) or the network's, for Claude to pass on. */
function libraryError(err: unknown): CommandError {
  return new CommandError(err instanceof Error ? err.message : String(err));
}

function st() {
  return useSchematicStore.getState();
}

function setStatus(status: BridgeStatus, detail?: string) {
  useSchematicStore.setState({ mcpBridgeStatus: status, mcpBridgeStatusDetail: detail });
}

function deviceNodes(): SchematicNode[] {
  return st().nodes.filter((n) => n.type === "device");
}

function requireDevice(nodeId: string): SchematicNode {
  const node = st().nodes.find((n) => n.id === nodeId);
  if (!node) throw new CommandError(`No device found with id "${nodeId}".`);
  if (node.type !== "device") throw new CommandError(`Node "${nodeId}" is not a device.`);
  return node;
}

function portSummary(p: Port) {
  return {
    id: p.id,
    label: p.label,
    direction: p.direction,
    signalType: p.signalType,
    ...(p.exclusiveGroup ? { exclusiveGroup: p.exclusiveGroup } : {}),
  };
}

/** Compact view of a room (container) node for get_schematic. `parentId`/`position`
 *  follow the same frame convention as devices — position is room-relative when the room
 *  is nested inside another room. Size follows the same `measured ?? width ?? style ??
 *  default` chain the rest of the app uses (snapUtils.nodeRect), so a room whose live
 *  measured size differs from its style isn't misreported; defaults mirror addRoom (400x300). */
/** FACE: where a node is on the canvas — absolute, nested rooms resolved — so Claude can lay a
 *  line with set_connection_path through the gaps it sees. */
function canvasRect(n: SchematicNode): { x: number; y: number; width: number; height: number } {
  const p = absolutePositionOf(n.id);
  const s = nodeSize(n);
  return { x: p.x, y: p.y, width: s.width, height: s.height };
}

function roomSummary(n: SchematicNode) {
  const style = (n.style ?? {}) as { width?: number; height?: number };
  return {
    roomId: n.id,
    label: (n.data as { label?: string }).label,
    position: n.position,
    parentId: n.parentId,
    width: n.measured?.width ?? (n.width as number | undefined) ?? style.width ?? 400,
    height: n.measured?.height ?? (n.height as number | undefined) ?? style.height ?? 300,
  };
}

/** Compact view of a note (sticky-note) node for get_schematic. `text` is a best-effort
 *  plain-text rendering of the note's stored HTML (see noteHtmlToText). `parentId` is
 *  reported because a note can be reparented into a room, making `position` room-relative. */
function noteSummary(n: SchematicNode) {
  return {
    noteId: n.id,
    text: noteHtmlToText((n.data as { html?: string }).html ?? ""),
    position: n.position,
    parentId: n.parentId,
  };
}

/** Find a note node by id, or throw a readable CommandError (mirrors requireDevice). */
function requireNote(noteId: string): SchematicNode {
  const node = st().nodes.find((n) => n.id === noteId);
  if (!node) throw new CommandError(`No note found with id "${noteId}".`);
  if (node.type !== "note") throw new CommandError(`Node "${noteId}" is not a note.`);
  return node;
}

/** Compact view of a device's modular slot, for get_device. `filled` is the quick
 *  flag; cardTemplateId/cardLabel describe the installed card (absent when empty). */
function slotSummary(s: InstalledSlot) {
  return {
    slotId: s.slotId,
    label: s.label,
    slotFamily: s.slotFamily,
    parentSlotId: s.parentSlotId,
    filled: Boolean(s.cardTemplateId),
    cardTemplateId: s.cardTemplateId,
    cardLabel: s.cardLabel,
  };
}

/** Find an installed slot on a device, or throw a readable CommandError. Used by the
 *  slot tools so they fully pre-validate before touching the structural swapCard
 *  action (which pushes an undo entry before its own guards). */
function requireSlot(device: SchematicNode, slotId: string): InstalledSlot {
  const slot = ((device.data as DeviceData).slots ?? []).find((s) => s.slotId === slotId);
  if (!slot) {
    throw new CommandError(`No slot found with id "${slotId}" on device "${device.id}".`);
  }
  return slot;
}

/** All rack-elevation pages in the schematic (racks live on their own page type,
 *  separate from the main device graph). */
function rackPages(): RackElevationPage[] {
  return st().pages.filter((p): p is RackElevationPage => p.type === "rack-elevation");
}

/** Compact view of a rack device placement, resolving the device's current label and
 *  inferred U height from its node. deviceLabel/heightU are null when the placement
 *  points at a node that no longer exists. */
function rackPlacementSummary(pl: RackDevicePlacement) {
  const data = st().nodes.find((n) => n.id === pl.deviceNodeId)?.data as DeviceData | undefined;
  return {
    placementId: pl.id,
    deviceNodeId: pl.deviceNodeId,
    deviceLabel: data?.label ?? null,
    uPosition: pl.uPosition,
    face: pl.face,
    halfRackSide: pl.halfRackSide,
    mountedOnShelfId: pl.mountedOnShelfId,
    heightU: data ? inferRackHeightU(data) : null,
  };
}

/** Resolve the rack-elevation page + rack for a rackId, failing on zero or multiple
 *  matches rather than guessing. Rack ids are intended to be unique; a duplicate means
 *  the file is already inconsistent, and silently mutating the first match would risk
 *  touching the wrong rack. */
function requireRack(rackId: string): { page: RackElevationPage; rack: RackData } {
  const matches: { page: RackElevationPage; rack: RackData }[] = [];
  for (const page of rackPages()) {
    for (const rack of page.racks) {
      if (rack.id === rackId) matches.push({ page, rack });
    }
  }
  if (matches.length === 0) throw new CommandError(`No rack found with id "${rackId}". Call list_racks first.`);
  if (matches.length > 1) throw new CommandError(`Rack id "${rackId}" is ambiguous (matches ${matches.length} racks).`);
  return matches[0];
}

/** Resolve the rack-elevation page + placement for a placementId, failing on zero or
 *  multiple matches (same reasoning as requireRack). */
function requirePlacement(placementId: string): { page: RackElevationPage; placement: RackDevicePlacement } {
  const matches: { page: RackElevationPage; placement: RackDevicePlacement }[] = [];
  for (const page of rackPages()) {
    for (const placement of page.placements) {
      if (placement.id === placementId) matches.push({ page, placement });
    }
  }
  if (matches.length === 0) throw new CommandError(`No rack placement found with id "${placementId}". Call list_racks first.`);
  if (matches.length > 1) throw new CommandError(`Placement id "${placementId}" is ambiguous (matches ${matches.length}).`);
  return matches[0];
}

/** The full discoverable set: the live community library (which already has the
 *  bundled fallback merged as a floor) plus this schematic's custom templates,
 *  de-duped by key. fetchTemplates() is internally cached, so repeated calls are
 *  cheap; on a network failure it falls back to the bundled subset. */
async function allTemplates(): Promise<DeviceTemplate[]> {
  let library: DeviceTemplate[];
  try {
    library = await fetchTemplates();
  } catch {
    library = getBundledTemplates();
  }
  const merged = new Map<string, DeviceTemplate>();
  for (const t of [...library, ...st().customTemplates]) {
    merged.set(t.id ?? t.deviceType, t);
  }
  return [...merged.values()];
}

// ── Floorplan helpers (Ship 10) ────────────────────────────────────

function floorplanPages(): FloorplanPage[] {
  return st().pages.filter((p): p is FloorplanPage => p.type === "floorplan");
}

function requireFloorplan(pageId: unknown): FloorplanPage {
  if (typeof pageId !== "string" || !pageId) throw new CommandError("pageId is required. Call list_floorplans first.");
  const page = floorplanPages().find((p) => p.id === pageId);
  if (!page) throw new CommandError(`No floorplan page found with id "${pageId}". Call list_floorplans first.`);
  return page;
}

function requireGroup(page: FloorplanPage, groupId: unknown): FloorplanSymbolGroup {
  if (typeof groupId !== "string" || !groupId) throw new CommandError("groupId is required. Call list_floorplans first.");
  const group = page.groups.find((g) => g.id === groupId);
  if (!group) throw new CommandError(`No symbol group "${groupId}" on floorplan "${page.id}". Call list_floorplans first.`);
  return group;
}

function requireSymbol(page: FloorplanPage, symbolId: unknown): FloorplanSymbol {
  if (typeof symbolId !== "string" || !symbolId) throw new CommandError("symbolId is required.");
  const symbol = page.symbols.find((sym) => sym.id === symbolId);
  if (!symbol) throw new CommandError(`No symbol "${symbolId}" on floorplan "${page.id}".`);
  return symbol;
}

/** Real-world metres from the drawing area's corner → paper mm on the sheet. Rejects
 *  positions that would land off the paper — a symbol nobody can see is a silent error. */
function realMToPaper(page: FloorplanPage, xM: number, yM: number): { x: number; y: number } {
  const area = drawingAreaMm(page);
  const pos = {
    x: area.x + realMmToPaperMm(xM * 1000, page.scaleDenominator),
    y: area.y + realMmToPaperMm(yM * 1000, page.scaleDenominator),
  };
  const sheet = sheetSizeMm(page);
  if (pos.x > sheet.w || pos.y > sheet.h) {
    const maxX = paperMmToRealMm(area.w, page.scaleDenominator) / 1000;
    const maxY = paperMmToRealMm(area.h, page.scaleDenominator) / 1000;
    throw new CommandError(
      `Position (${xM} m, ${yM} m) is off the sheet — at 1:${page.scaleDenominator} this sheet covers ${maxX.toFixed(1)} m × ${maxY.toFixed(1)} m.`,
    );
  }
  return pos;
}

/** Paper mm → real-world metres from the drawing area's corner (for reporting). */
function paperToRealM(page: FloorplanPage, pos: { x: number; y: number }): { xM: number; yM: number } {
  const area = drawingAreaMm(page);
  return {
    xM: Math.round(paperMmToRealMm(pos.x - area.x, page.scaleDenominator)) / 1000,
    yM: Math.round(paperMmToRealMm(pos.y - area.y, page.scaleDenominator)) / 1000,
  };
}

function validateShape(shape: unknown): FloorplanSymbolShape {
  if (typeof shape !== "string" || !(FLOORPLAN_SHAPES as readonly string[]).includes(shape)) {
    throw new CommandError(`shape must be one of ${FLOORPLAN_SHAPES.join(", ")}.`);
  }
  return shape as FloorplanSymbolShape;
}

function validatePaper(paperId: unknown): string {
  if (typeof paperId !== "string" || !PAPER_SIZES.some((p) => p.id === paperId)) {
    throw new CommandError(`paperId must be one of ${PAPER_SIZES.map((p) => p.id).join(", ")}.`);
  }
  return paperId;
}

function validateOrientation(o: unknown): "landscape" | "portrait" {
  if (o !== "landscape" && o !== "portrait") throw new CommandError('orientation must be "landscape" or "portrait".');
  return o;
}

function validateKind(k: unknown): "generic" | "loudspeaker" | "wifi" {
  if (k !== "generic" && k !== "loudspeaker" && k !== "wifi") throw new CommandError('kind must be "generic", "loudspeaker" or "wifi".');
  return k;
}

function validateLabelPosition(p: unknown): (typeof FLOORPLAN_LABEL_POSITIONS)[number] {
  if (typeof p !== "string" || !(FLOORPLAN_LABEL_POSITIONS as readonly string[]).includes(p)) {
    throw new CommandError(`labelPosition must be one of ${FLOORPLAN_LABEL_POSITIONS.join(", ")}.`);
  }
  return p as (typeof FLOORPLAN_LABEL_POSITIONS)[number];
}

function validateRotation(deg: unknown): number {
  if (typeof deg !== "number" || !Number.isFinite(deg)) throw new CommandError("labelRotationDeg must be a number of degrees (clockwise).");
  return deg;
}

/** A direction on the sheet: clockwise degrees, 0 = to the right, kept in [0, 360). */
function validateFacing(deg: unknown, name = "rotationDeg"): number {
  if (typeof deg !== "number" || !Number.isFinite(deg)) throw new CommandError(`${name} must be a number of degrees, clockwise, 0 = to the right of the sheet.`);
  return normalizeFacing(deg);
}

function normalizeFacing(deg: number): number {
  const d = Math.round((((deg % 360) + 360) % 360) * 100) / 100;
  return d === 360 ? 0 : d;
}

/** Group patch from an MCP spec: validates colors/shapes, drops undefined keys so a
 *  partial update never blanks a field the caller did not mention. */
function groupPatchFromSpec(spec: Partial<AddFloorplanGroupParams>, bisher?: Pick<FloorplanSymbolGroup, "symbolLibraryId" | "symbolImageSrc" | "symbolFill">): Partial<Omit<FloorplanSymbolGroup, "id">> {
  const patch: Partial<Omit<FloorplanSymbolGroup, "id">> = {};
  if (spec.label !== undefined) patch.label = requireText(spec.label, "label");
  if (spec.color !== undefined) {
    const c = validateHexColor(spec.color);
    if (!c.ok) throw new CommandError(c.error);
    patch.color = c.color;
  }
  if (spec.shape !== undefined) patch.shape = validateShape(spec.shape);
  if (spec.description !== undefined) patch.description = String(spec.description);
  if (spec.installNote !== undefined) patch.installNote = String(spec.installNote).trim() || undefined;
  if (spec.labelPrefix !== undefined) patch.labelPrefix = String(spec.labelPrefix) || undefined;
  if (spec.numbering !== undefined) {
    if (spec.numbering !== "line" && spec.numbering !== "sequence") throw new CommandError('numbering must be "sequence" or "line".');
    patch.numbering = spec.numbering === "line" ? "line" : undefined;
  }
  if (spec.templateId !== undefined) patch.templateId = String(spec.templateId) || undefined;
  if (spec.imageCaption !== undefined) patch.imageCaption = String(spec.imageCaption) || undefined;
  if (spec.glyph !== undefined) patch.glyph = String(spec.glyph).trim().slice(0, 2) || undefined;
  if (spec.rotationDeg !== undefined) patch.rotationDeg = Number(spec.rotationDeg) || undefined;
  if (spec.outlineColor !== undefined) patch.outlineColor = String(spec.outlineColor).trim() || undefined;
  if (spec.outlineWidthMm !== undefined) patch.outlineWidthMm = Math.max(0, Number(spec.outlineWidthMm));
  if (spec.trueSize !== undefined) patch.trueSize = spec.trueSize ? true : undefined;
  if (spec.footprint !== undefined) {
    if (spec.footprint !== "depth" && spec.footprint !== "height") throw new CommandError('footprint must be "depth" (width × depth) or "height" (width × height).');
    patch.footprint = spec.footprint === "height" ? "height" : undefined;
  }
  if (spec.imageUrl !== undefined) {
    const url = String(spec.imageUrl).trim();
    if (url && !/^(https?:|data:image\/)/i.test(url)) throw new CommandError("imageUrl must be an https URL (or a data:image URL).");
    patch.imageUrl = url || undefined;
  } else if (spec.templateId) {
    // The template's product shot is the legend picture unless the caller brings one.
    const template = getTemplateById(String(spec.templateId), st().customTemplates);
    if (template?.imageUrl) patch.imageUrl = template.imageUrl;
  }
  if (spec.hiddenInLegend !== undefined) patch.hiddenInLegend = Boolean(spec.hiddenInLegend) || undefined;
  if (spec.hidden !== undefined) patch.hidden = Boolean(spec.hidden) || undefined;
  if (spec.symbolLibraryId !== undefined) {
    const id = String(spec.symbolLibraryId).trim();
    patch.symbolLibraryId = id ? requirePlanSymbol(id) : undefined;
    if (!id) { patch.tintSymbol = undefined; patch.symbolFill = undefined; }
  }
  // Gone from the tools (every library symbol is a norm symbol); an old caller is told why.
  const tint = (spec as { tintSymbol?: unknown }).tintSymbol;
  if (tint !== undefined) patch.tintSymbol = Boolean(tint) || undefined;
  if (spec.symbolFill !== undefined) {
    const raw = String(spec.symbolFill).trim();
    if (!raw) patch.symbolFill = undefined;
    else {
      const c = validateHexColor(raw);
      if (!c.ok) throw new CommandError(c.error);
      patch.symbolFill = c.color.toLowerCase();
    }
  }
  pruefeNormzeichen(patch, bisher);
  return patch;
}

/** A norm symbol (BHE, EN 60617) stays black: no tint, no fill but white
 *  (SPEC-plansymbole-je-symbol.md §2). Checked against the symbol the group ends up with. */
function pruefeNormzeichen(patch: Partial<Omit<FloorplanSymbolGroup, "id">>, bisher?: Pick<FloorplanSymbolGroup, "symbolLibraryId" | "symbolImageSrc" | "symbolFill">): void {
  const zeichen = "symbolLibraryId" in patch ? patch.symbolLibraryId : bisher?.symbolLibraryId;
  const bild = "symbolImageSrc" in patch ? patch.symbolImageSrc : bisher?.symbolImageSrc;
  if (zeichenGesperrt({ symbolLibraryId: zeichen, symbolImageSrc: bild })) {
    const name = `"${symbolLibraryName(zeichen!)}"`;
    if (patch.tintSymbol) {
      throw new CommandError(`${name} is a norm symbol (BHE / EN 60617) and is always drawn black, so tintSymbol cannot be set. The only option is symbolFill "${WEISSER_GRUND}" (white background).`);
    }
    if (patch.symbolFill && patch.symbolFill !== WEISSER_GRUND) {
      throw new CommandError(`${name} is a norm symbol (BHE / EN 60617) and is always drawn black; its only fill is "${WEISSER_GRUND}" (white background), not ${patch.symbolFill}. The group colour still marks the layer on screen.`);
    }
    // Whatever an older group carried is dropped with the new symbol.
    if ("symbolLibraryId" in patch) {
      patch.tintSymbol = undefined;
      const fill = patch.symbolFill ?? bisher?.symbolFill;
      if (fill && fill.toLowerCase() !== WEISSER_GRUND) patch.symbolFill = undefined;
    }
  }
}

/** A library symbol id that this tab can draw. The catalogues are loaded at startup; an id
 *  that is not in them is refused with the closest names, so Claude does not store an id
 *  that draws nothing. */
function requirePlanSymbol(id: string): string {
  const categories = symbolLibraryCategories();
  if (findSymbolLibraryEntry(id, categories)) return id;
  const lib = symbolLibraryOf(id);
  if (!symbolLibraryInstalled(categories, lib.key)) {
    throw new CommandError(
      lib.key === "bhe"
        ? `The BHE symbol library is not loaded in this tab (it needs a signed-in FACE session, and a build that carries it), so "${id}" cannot be checked or drawn. Use an EN 60617-11 symbol (search_plan_symbols with library "qet") or leave symbolLibraryId out.`
        : `The ${lib.label} library is not loaded in this tab, so "${id}" cannot be checked. Try again in a moment.`,
    );
  }
  const words = (id.split("/").pop() ?? id).replace(/^qet:/, "").replace(/[-_]+/g, " ");
  const near = searchSymbolLibrary(words, categories.filter((c) => categoryLibrary(c) === lib.key), 3);
  const hint = near.length ? ` Closest: ${near.map((h) => `${h.id} (${h.name})`).join(", ")}.` : "";
  throw new CommandError(`No plan symbol "${id}". Find ids with search_plan_symbols.${hint}`);
}

/**
 * What a symbol stores for its own plan symbol `raw` in `group` (SPEC-plansymbole-je-symbol.md
 * §1): nothing when the group draws exactly that, or when `raw` is empty. A group with a
 * templateId draws its model's symbol and takes none of its symbols' own.
 */
function eigenesZeichenAusSpec(group: FloorplanSymbolGroup, raw: unknown): string | undefined {
  const id = raw === null || raw === undefined ? "" : String(raw).trim();
  if (!id) return undefined;
  if (istGeraetesymbol(group)) {
    throw new CommandError(`Group "${group.label}" draws its device model's symbol (templateId), so its symbols cannot carry their own. Put the symbol in a group without a template, e.g. "Elektro", or change the group's symbolLibraryId.`);
  }
  return eigenesZeichen(group, requirePlanSymbol(id));
}

/** A symbol's own plan symbol for the tools' answers; nothing when it draws its group's. */
const eigenesZeichenSummary = (sym: Pick<FloorplanSymbol, "symbolLibraryId">) => (sym.symbolLibraryId ? planSymbolSummary(sym.symbolLibraryId) : {});

/** The symbol a group draws, by id and name, for the tools' answers. */
function planSymbolSummary(id: string | undefined) {
  if (!id) return { symbolLibraryId: undefined, symbolName: undefined };
  return { symbolLibraryId: id, symbolName: findSymbolLibraryEntry(id)?.name };
}

/** One coverage area as the tools report it. */
function coverageSummary(page: FloorplanPage, c: FloorplanCoverage) {
  return {
    // rangeM is what is drawn: computed from the lens for a camera, else the typed reach.
    coverageId: c.id, shape: c.shape, rangeM: Number(effectiveRangeM(c).toFixed(2)),
    /** Where the reach comes from. "optics": change megapixels, angle or DORI level to
     *  change it; "typed": set rangeM. */
    rangeFrom: c.optics ? "optics" as const : "typed" as const,
    apertureDeg: c.apertureDeg, widthM: c.widthM,
    optics: c.optics ? { megapixels: c.optics.megapixels, dori: c.optics.dori, aspectRatio: c.optics.aspectRatio } : undefined,
    /** Where the area looks on the sheet (clockwise, 0 = right) — for an area on a symbol,
     *  the symbol's turn plus offsetDeg. */
    rotationDeg: normalizeFacing(coverageRotationDeg(c, page.symbols)),
    /** An area on a symbol: how far it looks off the symbol's own direction (an off-axis lens). */
    offsetDeg: c.symbolId ? normalizeFacing(c.rotationDeg ?? 0) : 0,
    symbolId: c.symbolId, groupId: c.groupId, label: coverageLabelOf(c, page.symbols),
    xMm: c.positionMm.x, yMm: c.positionMm.y, hidden: c.hidden ?? false,
  };
}

/** One display as the tools report it. */
function displaySummary(p: FloorplanProjection) {
  const picture = pictureSize(p.widthM, p.heightM, p.aspect);
  return {
    symbolId: p.symbolId, model: p.model, aspect: p.aspect,
    diagonalIn: Math.round(picture.diagonalIn), widthM: Number(picture.widthM.toFixed(2)), heightM: Number(picture.heightM.toFixed(2)),
    lowerEdgeM: p.screenBottomM, pixelsV: p.viewing?.pixelsV, hasAudienceArea: Boolean(p.audience), hidden: p.hidden ?? false,
  };
}

function requireCoverage(page: FloorplanPage, coverageId: unknown): FloorplanCoverage {
  const coverage = typeof coverageId === "string" ? (page.coverages ?? []).find((c) => c.id === coverageId) : undefined;
  if (!coverage) throw new CommandError(`No coverage area "${String(coverageId)}" on floorplan "${page.id}". list_floorplans reports them under coverages.`);
  return coverage;
}

function floorplanSummary(page: FloorplanPage) {
  const deviceLabel = (id?: string) => (id ? (st().nodes.find((n) => n.id === id)?.data as DeviceData | undefined)?.label ?? null : null);
  const counts = new Map<string, number>();
  for (const sym of page.symbols) counts.set(sym.groupId, (counts.get(sym.groupId) ?? 0) + 1);
  const area = drawingAreaMm(page);
  return {
    pageId: page.id,
    label: page.label,
    /** Set on a Simulationsplan: the floorplan whose building and loudspeakers it shows.
     *  Read it with get_floorplan_simulation; its symbols are that floorplan's. */
    ...(page.simulationOf ? { simulationOf: page.simulationOf } : {}),
    paperId: page.paperId,
    orientation: page.orientation,
    scale: `1:${page.scaleDenominator}`,
    scaleDenominator: page.scaleDenominator,
    labelTemplate: effectiveLabelTemplate(page),
    /** Real-world extent the drawing area covers at this scale, in metres. */
    coversM: {
      width: Math.round(paperMmToRealMm(area.w, page.scaleDenominator)) / 1000,
      height: Math.round(paperMmToRealMm(area.h, page.scaleDenominator)) / 1000,
    },
    underlay: page.underlay
      ? { present: true, sourceName: page.underlay.sourceName, kind: page.underlay.kind, pageNumber: page.underlay.pageNumber, calibrated: page.underlay.mmPerPx !== undefined, rotationDeg: page.underlay.rotationDeg ?? 0 }
      : { present: false },
    groups: page.groups.map((g) => ({
      groupId: g.id, label: g.label, color: g.color, shape: g.shape, description: g.description,
      labelPrefix: g.labelPrefix, numbering: g.numbering ?? "sequence", templateId: g.templateId, hiddenInLegend: g.hiddenInLegend ?? false,
      imageUrl: g.imageUrl, hasUploadedImage: Boolean(g.imageSrc), imageCaption: g.imageCaption, glyph: g.glyph,
      hasUploadedSymbol: Boolean(g.symbolImageSrc), ...planSymbolSummary(g.symbolLibraryId), symbolFill: g.symbolFill ?? null,
      rotationDeg: g.rotationDeg, hidden: g.hidden ?? false,
      outlineColor: g.outlineColor, outlineWidthMm: g.outlineWidthMm,
      trueSize: g.trueSize ?? false, footprint: g.footprint ?? "depth",
      /** With trueSize: symbols whose device lacks the two dimensions and so stay a pictogram. */
      symbolsWithoutSize: g.trueSize
        ? page.symbols.filter((sym) => sym.groupId === g.id && !footprintSidesMm(g, sym.deviceNodeId ? (st().nodes.find((n) => n.id === sym.deviceNodeId)?.data as DeviceData | undefined) : undefined)).map((sym) => sym.id)
        : undefined,
      symbolCount: counts.get(g.id) ?? 0,
    })),
    symbols: page.symbols.map((sym) => ({
      symbolId: sym.id, groupId: sym.groupId, label: sym.label, lineNo: sym.lineNo, seq: sym.seq, deviceId: sym.deviceNodeId,
      deviceLabel: deviceLabel(sym.deviceNodeId), ...paperToRealM(page, sym.positionMm), notes: sym.notes,
      /** Its own plan symbol, when it does not draw its group's. */
      ...eigenesZeichenSummary(sym),
      labelRotationDeg: sym.labelRotationDeg ?? 0,
      /** Which way the symbol faces: clockwise degrees, 0 = to the right of the sheet. */
      rotationDeg: sym.rotationDeg ?? 0,
    })),
    legend: {
      visible: page.legend.visible, title: page.legend.title, notesTitle: page.legend.notesTitle,
      notes: page.legend.notes ?? [], showImages: page.legend.showImages, onlyUsedGroups: page.legend.onlyUsedGroups,
      positionMm: page.legend.positionMm, widthMm: page.legend.widthMm, minHeightMm: page.legend.minHeightMm,
      showCompany: legendShowsCompany(page.legend),
      showLines: page.legend.showLines, linesTitle: page.legend.linesTitle, showStructures: page.legend.showStructures !== false,
    },
    /** The planning company's block (Preferences → Company) prints at the foot of the legend when set. */
    companyProfile: { present: Boolean(st().companyProfile.name.trim() || st().companyProfile.logo), name: st().companyProfile.name },
    /** Amplifier lines: number ↔ channel binding (details and load via list_floorplan_lines). */
    lines: planLines(page).map((stored) => resolveLine(stored, st().nodes)).map((l) => ({ lineNo: l.lineNo, name: l.name, ampDeviceId: l.ampNodeId, ampPortId: l.ampPortId, mode: l.mode, tapW: l.tapW })),
    /** White covers over the underlay, in paper mm. */
    masks: page.masks.map((m) => ({ maskId: m.id, xMm: m.positionMm.x, yMm: m.positionMm.y, wMm: m.sizeMm.w, hMm: m.sizeMm.h })),
    /** Detection and surveillance areas — what the cameras see, what the detectors reach.
     *  Ranges are metres on site; an area with a symbolId follows and turns with that device. */
    coverages: (page.coverages ?? []).map((c) => coverageSummary(page, c)),
    /** Displays drawn in their true size: the picture hangs on its symbol and faces the
     *  way that symbol is turned. Sizes are metres on site. */
    displays: (page.projections ?? []).filter((p) => p.kind === "display").map(displaySummary),
    drawingBlock: {
      visible: page.drawingBlock.visible, title: page.drawingBlock.title, subtitle: page.drawingBlock.subtitle,
      fields: page.drawingBlock.fields.map((f) => ({ label: f.label, value: f.value, wide: f.wide ?? false })),
      revisions: page.drawingBlock.revisions, revisionHeaders: page.drawingBlock.revisionHeaders,
      disclaimer: page.drawingBlock.disclaimer, showLogo: page.drawingBlock.showLogo,
      showNorthArrow: page.drawingBlock.showNorthArrow, northRotationDeg: page.drawingBlock.northRotationDeg,
      positionMm: page.drawingBlock.positionMm, widthMm: page.drawingBlock.widthMm, minHeightMm: page.drawingBlock.minHeightMm,
    },
    notes: page.notes.map((n) => ({ noteId: n.id, text: n.text, ...paperToRealM(page, n.positionMm), widthMm: n.widthMm, fontSizeMm: n.fontSizeMm, boxed: n.boxed ?? false })),
    structures: (page.structures ?? []).map((s) => structureSummary(page, s)),
    roomHeightM: page.deckenhoeheM ?? null,
    /** 0 = ground floor, 1 = first floor, -1 = basement; null until set (set_floorplan_storey). */
    storey: page.geschoss ?? null,
    /** Where cables change storey; the same riserId stands on every plan the point reaches. */
    riserPoints: riserSummaries(page),
    /** Rooms with what stands in them (detect_floorplan_rooms, set_floorplan_room). */
    rooms: roomSummaries(page),
    cablesVisible: !page.hideCables,
    ...cableSummaries(page),
  };
}

/** Where the devices added for one batch of floorplan symbols land on the schematic: a grid
 *  below everything already there, six to a row, so they neither stack on one spot nor sit
 *  on top of the existing signal flow. */
function schematicSpots(): () => { x: number; y: number } {
  const devices = st().nodes.filter((n) => !n.parentId);
  const left = devices.length ? Math.min(...devices.map((n) => n.position.x)) : 0;
  const top = devices.length ? Math.max(...devices.map((n) => n.position.y + nodeSize(n).height)) + 80 : 0;
  let i = 0;
  return () => {
    const spot = { x: left + (i % 6) * 200, y: top + Math.floor(i / 6) * 100 };
    i += 1;
    return spot;
  };
}

/** The device a placed symbol stands for: the one named, or one added to the schematic from
 *  the symbol's or its group's template. Claude never places a symbol without a device. */
function deviceForSymbol(spec: FloorplanSymbolSpec, group: FloorplanSymbolGroup, source: DeviceSource): { id: string; created: boolean } {
  if (spec.deviceId !== undefined && spec.deviceId !== null) return { id: requireDevice(spec.deviceId).id, created: false };
  const templateId = spec.templateId ?? group.templateId;
  if (!templateId) {
    throw new CommandError(
      `A symbol has to stand for a device on the schematic. Pass deviceId (from get_schematic, or add_device first), ` +
      `or templateId to add the device with the symbol — or give group "${group.label}" a templateId (update_floorplan_group).`,
    );
  }
  if (!source) throw new CommandError("Templates are not loaded.");
  const added = addDeviceCore({ templateId, label: spec.deviceLabel, ...source.nextSpot() }, source.templates);
  return { id: added.nodeId, created: true };
}

/** Templates and schematic spots for symbols that bring their device along; null when every
 *  symbol of the batch names an existing device. */
type DeviceSource = { templates: DeviceTemplate[]; nextSpot: () => { x: number; y: number } } | null;

function placeSymbolCore(page: FloorplanPage, spec: FloorplanSymbolSpec, source: DeviceSource) {
  const live = requireFloorplan(page.id); // re-read: earlier batch items change numbering
  const group = requireGroup(live, spec.groupId);
  if (spec.deviceId !== undefined && spec.deviceId !== null) requireDevice(spec.deviceId);
  const pos = validateRealPosition(spec.xM, spec.yM);
  if (!pos.ok) throw new CommandError(pos.error);
  const positionMm = realMToPaper(live, pos.xM, pos.yM);
  const label = spec.label !== undefined ? requireText(spec.label, "label") : undefined;
  if (spec.seq !== undefined && (!Number.isInteger(spec.seq) || spec.seq < 1)) throw new CommandError("seq must be a whole number ≥ 1.");
  const placement = spec.labelPosition !== undefined ? labelPlacementFor(validateLabelPosition(spec.labelPosition), live.symbolSizeMm, live.labelSizeMm) : {};
  const symbolLibraryId = eigenesZeichenAusSpec(group, spec.symbolLibraryId);
  // Last, once everything else has been checked: a refused symbol must not leave a device behind.
  const device = deviceForSymbol(spec, group, source);
  const symbolId = st().addFloorplanSymbol(live.id, {
    groupId: group.id,
    deviceNodeId: device.id,
    positionMm,
    label,
    lineNo: spec.lineNo !== undefined ? String(spec.lineNo).trim() || undefined : undefined,
    seq: spec.seq,
    ...placement,
    labelRotationDeg: spec.labelRotationDeg !== undefined ? validateRotation(spec.labelRotationDeg) : undefined,
    // Unset, the symbol faces the way its group is set up (store.addFloorplanSymbol).
    rotationDeg: spec.rotationDeg !== undefined ? validateFacing(spec.rotationDeg) : undefined,
    notes: spec.notes ? String(spec.notes) : undefined,
    ...(symbolLibraryId ? { symbolLibraryId } : {}),
  });
  const placed = requireFloorplan(page.id).symbols.find((sym) => sym.id === symbolId);
  return { symbolId, label: placed?.label ?? label, lineNo: placed?.lineNo, seq: placed?.seq, groupId: group.id, ...eigenesZeichenSummary({ symbolLibraryId }), deviceId: device.id, ...(device.created ? { deviceCreated: true } : {}), xM: pos.xM, yM: pos.yM, rotationDeg: placed?.rotationDeg ?? 0 };
}

function addNoteCore(page: FloorplanPage, spec: FloorplanNoteSpec) {
  const text = requireText(spec.text, "text");
  const pos = validateRealPosition(spec.xM, spec.yM);
  if (!pos.ok) throw new CommandError(pos.error);
  const positionMm = realMToPaper(page, pos.xM, pos.yM);
  let color: string | undefined;
  if (spec.color !== undefined) {
    const c = validateHexColor(spec.color);
    if (!c.ok) throw new CommandError(c.error);
    color = c.color;
  }
  const noteId = st().addFloorplanNote(page.id, {
    positionMm,
    text,
    widthMm: typeof spec.widthMm === "number" && spec.widthMm >= 10 ? spec.widthMm : undefined,
    fontSizeMm: typeof spec.fontSizeMm === "number" && spec.fontSizeMm > 0 ? spec.fontSizeMm : undefined,
    boxed: spec.boxed ?? true,
    color,
  });
  return { noteId, text, xM: pos.xM, yM: pos.yM };
}

// ── Cables, ducts and trays on a floor plan ──────────────────────────────────────────────

const LAYING: Record<NonNullable<FloorplanCableSpec["laying"]>, KabelVerlegung> = { ceiling: "decke", wall: "wand", floor: "boden", duct: "kanal", tray: "buehne" };
const LAYING_BACK = Object.fromEntries(Object.entries(LAYING).map(([k, v]) => [v, k])) as Record<KabelVerlegung, string>;

/** Cables with number, type, ends and measured length; ducts and trays with what lies in them. */
function cableSummaries(page: FloorplanPage) {
  const ctx = kabelKontextJetzt();
  const zeilen = new Map(kabelZeilen(page, ctx).map((z) => [z.id, z]));
  return {
    cables: (page.cables ?? []).map((c) => {
      const z = zeilen.get(c.id);
      return {
        cableId: c.id,
        number: z?.nummer ?? "", type: z?.typ ?? "",
        laying: LAYING_BACK[c.verlegung],
        from: z?.von ?? "", to: z?.nach ?? "",
        fromSymbolId: c.von?.art === "symbol" ? c.von.symbolId : undefined,
        toSymbolId: c.nach?.art === "symbol" ? c.nach.symbolId : undefined,
        fromRiserId: c.von?.art === "steigepunkt" ? c.von.id : undefined,
        toRiserId: c.nach?.art === "steigepunkt" ? c.nach.id : undefined,
        abgang: c.bezug?.art === "abgang" ? { pageId: c.bezug.pageId, abgangId: c.bezug.abgangId } : undefined,
        connectionId: c.bezug?.art === "verbindung" ? c.bezug.edgeId : undefined,
        referenceGone: z?.tot ?? false,
        lengthM: z?.laenge.gesamtM ?? 0,
        runM: z?.laenge.streckeM ?? 0, heightShareM: z?.laenge.hoeheM ?? 0, extraM: z?.laenge.zuschlagM ?? 0,
        heightMissing: z?.laenge.ohneHoehe ?? false,
        points: kabelPunkte(c, page).map((p) => paperToRealM(page, p)),
      };
    }),
    ducts: (page.trassen ?? []).map((tr) => ({
      cableId: tr.id,
      kind: tr.art === "kanal" ? "duct" : "tray",
      label: tr.label ?? "", heightM: tr.hoeheM ?? null, widthMm: tr.breiteMm ?? null,
      lengthM: trasseLaengeM(tr, page),
      cablesInIt: kabelInTrasse(tr, page).map((c) => c.id),
      points: tr.punkteMm.map((p) => paperToRealM(page, p)),
    })),
  };
}

/** Riser points of one plan: where they stand, whether they were moved into place, where else they are. */
function riserSummaries(page: FloorplanPage) {
  const alle = new Map(alleSteigepunkte(st().pages).map((s) => [s.id, s]));
  return (page.steigepunkte ?? []).map((s) => {
    const ganz = alle.get(s.id);
    const bereich = ganz ? steigepunktBereich(ganz) : undefined;
    return {
      riserId: s.id, name: s.name, ...paperToRealM(page, s.positionMm),
      /** false: put here by itself from another storey, not yet moved to where it really is. */
      placed: s.ausgerichtet !== false,
      fromStorey: bereich?.von ?? null, toStorey: bereich?.bis ?? null,
      alsoOn: (ganz?.orte ?? []).filter((o) => o.plan.id !== page.id).map((o) => ({ pageId: o.plan.id, storey: o.plan.geschoss ?? null, placed: o.punkt.ausgerichtet !== false })),
    };
  });
}

/** Rooms of one plan: outline, area next to the stated one, height, and the symbols standing in each. */
function roomSummaries(page: FloorplanPage) {
  const drin = new Map<string, string[]>();
  for (const s of page.symbols) {
    const r = raumAn(page, s.positionMm);
    if (r) drin.set(r.id, [...(drin.get(r.id) ?? []), s.id]);
  }
  return (page.rooms ?? []).map((r) => ({
    roomId: r.id, number: r.nummer ?? "", name: r.name,
    /** null: the plan's room height applies. */
    heightM: r.hoeheM ?? null,
    areaM2: raumFlaecheM2(r, page.scaleDenominator) ?? null,
    /** The area the architect states on the plan. */
    statedAreaM2: r.flaecheStempelM2 ?? null,
    source: r.quelle === "erkannt" ? "detected" : r.quelle === "hand" ? "drawn" : "mcp",
    /** area: outline and stated area disagree · double: two labels in one outline · no-outline: the walls do not close it in. */
    check: r.pruefen === "flaeche" ? "area" : r.pruefen === "doppelt" ? "double" : r.pruefen === "ohne-umriss" ? "no-outline" : null,
    /** true: closed in by walls but not labelled — offered; it counts as a room once it has a name. */
    offered: r.vorschlag ?? false,
    at: paperToRealM(page, r.ortMm),
    outline: (r.umrissMm ?? []).map((p) => paperToRealM(page, p)),
    symbolIds: drin.get(r.id) ?? [],
  }));
}

function cablePoints(page: FloorplanPage, points: unknown): { x: number; y: number }[] {
  if (!Array.isArray(points) || points.length < 2) throw new CommandError("points needs at least two { xM, yM } — the start and the end of the run.");
  return points.map((pt) => {
    const pos = validateRealPosition(pt?.xM, pt?.yM);
    if (!pos.ok) throw new CommandError(pos.error);
    return realMToPaper(page, pos.xM, pos.yM);
  });
}

function nonNegative(v: unknown, name: string): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new CommandError(`${name} must be a number of 0 or more.`);
  return v;
}

/** A cable spec checked against the plan and the project: ends, reference, laying. */
function cablePatchFromSpec(page: FloorplanPage, spec: Partial<FloorplanCableSpec>, current?: FloorplanCable): Partial<Omit<FloorplanCable, "id">> {
  const patch: Partial<Omit<FloorplanCable, "id">> = {};
  const symbol = (id: unknown, name: string) => {
    const s = page.symbols.find((x) => x.id === id);
    if (!s) throw new CommandError(`${name} "${String(id)}" is not a symbol on floorplan "${page.id}". Call list_floorplans first.`);
    return s;
  };
  const riser = (id: unknown, name: string) => {
    const s = (page.steigepunkte ?? []).find((x) => x.id === id);
    if (!s) throw new CommandError(`${name} "${String(id)}" is not a riser point on floorplan "${page.id}". list_floorplans reports them under riserPoints.`);
    return s;
  };
  if (spec.fromSymbolId !== undefined && spec.fromRiserId !== undefined) throw new CommandError("Give fromSymbolId or fromRiserId, not both.");
  if (spec.toSymbolId !== undefined && spec.toRiserId !== undefined) throw new CommandError("Give toSymbolId or toRiserId, not both.");
  const von = spec.fromSymbolId !== undefined ? symbol(spec.fromSymbolId, "fromSymbolId") : undefined;
  const nach = spec.toSymbolId !== undefined ? symbol(spec.toSymbolId, "toSymbolId") : undefined;
  const vonSt = spec.fromRiserId !== undefined ? riser(spec.fromRiserId, "fromRiserId") : undefined;
  const nachSt = spec.toRiserId !== undefined ? riser(spec.toRiserId, "toRiserId") : undefined;
  const a = von ?? vonSt;
  const b = nach ?? nachSt;
  if (spec.points !== undefined) patch.punkteMm = cablePoints(page, spec.points);
  else if (!current && a && b) patch.punkteMm = [{ ...a.positionMm }, { ...b.positionMm }];
  if (vonSt) patch.von = { art: "steigepunkt", id: vonSt.id };
  else if (von) patch.von = { art: "symbol", symbolId: von.id };
  else if (spec.fromText !== undefined) patch.von = spec.fromText.trim() ? { art: "verweis", text: spec.fromText.trim(), ...(spec.fromExtraM !== undefined ? { hoeheM: nonNegative(spec.fromExtraM, "fromExtraM") } : {}) } : undefined;
  if (nachSt) patch.nach = { art: "steigepunkt", id: nachSt.id };
  else if (nach) patch.nach = { art: "symbol", symbolId: nach.id };
  else if (spec.toText !== undefined) patch.nach = spec.toText.trim() ? { art: "verweis", text: spec.toText.trim(), ...(spec.toExtraM !== undefined ? { hoeheM: nonNegative(spec.toExtraM, "toExtraM") } : {}) } : undefined;
  if (spec.laying !== undefined) {
    if (!(spec.laying in LAYING)) throw new CommandError(`laying must be one of ${Object.keys(LAYING).join(", ")}.`);
    patch.verlegung = LAYING[spec.laying];
  }
  if (spec.heightM !== undefined) patch.hoeheM = nonNegative(spec.heightM, "heightM");
  if (spec.abgang !== undefined && spec.connectionId !== undefined) throw new CommandError("Give abgang or connectionId, not both — a cable is one thing in the project.");
  if (spec.abgang !== undefined) {
    const v = st().pages.find((p) => p.id === spec.abgang!.pageId && p.type === "verteiler") as VerteilerPage | undefined;
    if (!v) throw new CommandError(`No Verteiler page "${spec.abgang.pageId}".`);
    if (!alleAbgaenge(v).some((a) => a.abgang.id === spec.abgang!.abgangId)) throw new CommandError(`No outgoing cable "${spec.abgang.abgangId}" on Verteiler "${v.id}".`);
    patch.bezug = { art: "abgang", pageId: v.id, abgangId: spec.abgang.abgangId };
  }
  if (spec.connectionId !== undefined) {
    if (!st().edges.some((e) => e.id === spec.connectionId)) throw new CommandError(`No connection "${spec.connectionId}" in the schematic. Call get_schematic first.`);
    patch.bezug = { art: "verbindung", edgeId: spec.connectionId };
  }
  if (spec.type !== undefined) patch.typ = spec.type.trim() || undefined;
  if (spec.number !== undefined) patch.nummer = spec.number.trim() || undefined;
  if (spec.extraM !== undefined) patch.zuschlagM = nonNegative(spec.extraM, "extraM") || undefined;
  return patch;
}

function trassePatchFromSpec(page: FloorplanPage, spec: Partial<FloorplanCableSpec>): Partial<Omit<FloorplanTrasse, "id">> {
  const patch: Partial<Omit<FloorplanTrasse, "id">> = {};
  if (spec.kind === "duct" || spec.kind === "tray") patch.art = spec.kind === "duct" ? "kanal" : "buehne";
  if (spec.points !== undefined) patch.punkteMm = cablePoints(page, spec.points);
  if (spec.heightM !== undefined) patch.hoeheM = nonNegative(spec.heightM, "heightM");
  if (spec.widthMm !== undefined) patch.breiteMm = nonNegative(spec.widthMm, "widthMm") || undefined;
  if (spec.label !== undefined) patch.label = spec.label.trim() || undefined;
  return patch;
}

/** A structure spec checked and converted to paper mm: kind, run, type, width, height, layer. */
function structurePatchFromSpec(page: FloorplanPage, spec: Partial<FloorplanStructureSpec>): Partial<Omit<FloorplanStructure, "id">> {
  const patch: Partial<Omit<FloorplanStructure, "id">> = {};
  if (spec.kind !== undefined) {
    if (!FLOORPLAN_STRUCTURE_KINDS.includes(spec.kind)) throw new CommandError(`kind must be one of ${FLOORPLAN_STRUCTURE_KINDS.join(", ")}.`);
    patch.kind = spec.kind;
  }
  if (spec.points !== undefined) {
    if (!Array.isArray(spec.points) || spec.points.length < 2) throw new CommandError("points needs at least two { xM, yM } — the run's start and end.");
    patch.pointsMm = spec.points.map((pt) => {
      const pos = validateRealPosition(pt?.xM, pt?.yM);
      if (!pos.ok) throw new CommandError(pos.error);
      return realMToPaper(page, pos.xM, pos.yM);
    });
  }
  if (spec.trussType !== undefined) {
    const tt = TRUSS_TYPES.find((x) => x.id.toLowerCase() === String(spec.trussType).trim().toLowerCase());
    if (!tt) throw new CommandError(`trussType must be one of ${TRUSS_TYPES.map((x) => x.id).join(", ")}.`);
    patch.trussType = tt.id;
  }
  if (spec.widthMm !== undefined) {
    if (typeof spec.widthMm !== "number" || !(spec.widthMm >= 20 && spec.widthMm <= 3000)) throw new CommandError("widthMm must be a real width between 20 and 3000 mm.");
    patch.widthMm = spec.widthMm;
  }
  if (spec.heightM !== undefined) {
    if (typeof spec.heightM !== "number" || !(spec.heightM >= 0 && spec.heightM <= 100)) throw new CommandError("heightM must be the underside height in metres (0–100).");
    patch.heightM = spec.heightM;
  }
  if (spec.label !== undefined) patch.label = String(spec.label).trim() || undefined;
  if (spec.groupId !== undefined) patch.groupId = spec.groupId ? requireGroup(page, spec.groupId).id : undefined;
  const hex = (v: unknown, name: string) => {
    const c = validateHexColor(v);
    if (!c.ok) throw new CommandError(`${name}: ${c.error}`);
    return c.color;
  };
  if (spec.color !== undefined) patch.color = hex(spec.color, "color");
  if (spec.lineWidthMm !== undefined) {
    if (typeof spec.lineWidthMm !== "number" || !(spec.lineWidthMm >= 0.1 && spec.lineWidthMm <= 2)) throw new CommandError("lineWidthMm must be between 0.1 and 2 (paper mm).");
    patch.lineWidthMm = spec.lineWidthMm;
  }
  if (spec.lineStyle !== undefined) {
    if (spec.lineStyle !== "solid" && spec.lineStyle !== "dashed") throw new CommandError("lineStyle must be solid or dashed.");
    patch.lineStyle = spec.lineStyle;
  }
  if (spec.fillColor !== undefined) patch.fillColor = spec.fillColor === null ? undefined : hex(spec.fillColor, "fillColor");
  if (spec.fillOpacity !== undefined) {
    if (typeof spec.fillOpacity !== "number" || !(spec.fillOpacity >= 0 && spec.fillOpacity <= 1)) throw new CommandError("fillOpacity must be between 0 and 1.");
    patch.fillOpacity = spec.fillOpacity;
  }
  for (const k of ["showCaption", "captionType", "captionLength", "captionHeight"] as const) {
    if (spec[k] !== undefined) patch[k] = spec[k] ? undefined : false;
  }
  if (spec.captionSide !== undefined) {
    if (spec.captionSide !== "above" && spec.captionSide !== "below") throw new CommandError("captionSide must be above or below.");
    patch.captionSide = spec.captionSide;
  }
  if (spec.captionSizeMm !== undefined) {
    if (typeof spec.captionSizeMm !== "number" || !(spec.captionSizeMm >= 1 && spec.captionSizeMm <= 10)) throw new CommandError("captionSizeMm must be between 1 and 10 (paper mm).");
    patch.captionSizeMm = spec.captionSizeMm;
  }
  return patch;
}

function structureSummary(page: FloorplanPage, s: FloorplanStructure) {
  return {
    structureId: s.id,
    kind: s.kind,
    ...(s.kind === "truss" ? { trussType: trussTypeOf(s).id } : {}),
    widthMm: structureWidthMm(s),
    lengthM: Math.round(structureLengthM(s, page.scaleDenominator) * 100) / 100,
    points: s.pointsMm.map((p) => paperToRealM(page, p)),
    ...(s.heightM !== undefined ? { heightM: s.heightM } : {}),
    ...(s.label ? { label: s.label } : {}),
    ...(s.groupId ? { groupId: s.groupId } : {}),
    ...(s.hidden ? { hidden: true } : {}),
    ...(s.color ? { color: s.color } : {}),
    ...(s.lineStyle ? { lineStyle: s.lineStyle } : {}),
    ...(s.lineWidthMm ? { lineWidthMm: s.lineWidthMm } : {}),
    ...(s.fillColor ? { fillColor: s.fillColor, fillOpacity: s.fillOpacity ?? 0.25 } : {}),
    ...(s.showCaption === false ? { showCaption: false } : {}),
    ...(s.captionSide ? { captionSide: s.captionSide } : {}),
  };
}

function revisionFromSpec(existing: FloorplanRevision[], spec: Partial<AddFloorplanRevisionParams>): FloorplanRevision {
  return {
    index: typeof spec.index === "string" && spec.index.trim() ? spec.index.trim() : nextRevisionIndex(existing),
    date: typeof spec.date === "string" && spec.date.trim() ? spec.date.trim() : formatPlanDate(),
    description: requireText(spec.description, "description"),
    author: spec.author ? String(spec.author) : undefined,
    checkedBy: spec.checkedBy ? String(spec.checkedBy) : undefined,
  };
}

function resolveTemplate(templateId: string, list: DeviceTemplate[]): DeviceTemplate | undefined {
  return (
    getTemplateById(templateId, st().customTemplates) ??
    list.find((t) => (t.id ?? t.deviceType) === templateId) ??
    list.find((t) => t.deviceType === templateId)
  );
}

/** Resolve a (portId, face) to the React Flow handle id the UI would use, by
 *  asking the same geometry helper that lays out the node's handles. */
function resolveHandle(node: SchematicNode, portId: string, face: PortFace | undefined): string {
  const nodeMap = new Map(st().nodes.map((n) => [n.id, n] as const));
  const candidates = getPortAbsolutePositions(node, nodeMap)
    .filter((h) => h.portId === portId)
    .map((h) => h.handleId);
  const res = resolveHandleFromCandidates(candidates, portId, face);
  if (!res.ok) throw new CommandError(res.error);
  return res.handleId;
}

// ---------------------------------------------------------------------------
// Shared cores — one device / one connection. Used by both the singular tools and
// the batch tools (add_devices / connect_devices_batch), so the two stay identical.
// Each throws CommandError on failure.
// ---------------------------------------------------------------------------
function addDeviceCore(spec: AddDeviceParams, templates: DeviceTemplate[]) {
  const { templateId, label, x, y } = spec;
  if (!templateId) throw new CommandError("templateId is required.");
  const tpl = resolveTemplate(templateId, templates);
  if (!tpl) throw new CommandError(`No template found for "${templateId}". Use search_templates first.`);
  const position = { x: x ?? 0, y: y ?? 0 };
  const before = new Set(st().nodes.map((n) => n.id));
  st().addDevice(tpl, position);
  const added = st().nodes.find((n) => !before.has(n.id));
  if (!added) throw new CommandError("Device was not added (no new node appeared).");
  const renamed = Boolean(label && label !== tpl.label);
  if (renamed) st().updateDeviceLabel(added.id, label!);
  // Report the final label — `added` was captured before the rename, so read the
  // applied custom label rather than the stale template label.
  return { nodeId: added.id, label: renamed ? label! : (added.data as DeviceData).label, position };
}

function connectDevicesCore(p: ConnectDevicesParams) {
  const sourceNode = requireDevice(p.sourceNodeId);
  const targetNode = requireDevice(p.targetNodeId);
  const sourceHandle = resolveHandle(sourceNode, p.sourcePortId, p.sourceFace);
  const targetHandle = resolveHandle(targetNode, p.targetPortId, p.targetFace);
  const connection: Connection = {
    source: p.sourceNodeId,
    sourceHandle,
    target: p.targetNodeId,
    targetHandle,
  };
  if (!st().isValidConnection(connection)) {
    const why = st().explainConnectionRefusal(connection)?.message;
    throw new CommandError(
      why
        ? `That connection is not valid: ${why}`
        : `That connection is not valid (incompatible direction/signal, duplicate, or self-connection).`,
    );
  }
  const edgesBefore = st().edges;
  const before = new Set(edgesBefore.map((e) => e.id));
  st().onConnect(connection);
  const edge = st().edges.find((e) => !before.has(e.id));
  if (!edge) {
    // isValidConnection passed, but onConnect can still bail into the
    // incompatible-connection flow (connector/signal needs an adapter, or there
    // are zero/multiple adapter matches), leaving a pending UI prompt and no
    // edge. Clear that pending state and report honestly rather than claiming
    // a connection that never happened.
    useSchematicStore.setState({ pendingIncompatibleConnection: null });
    throw new CommandError(
      "Connection was not created — these ports are incompatible and need an adapter device between them.",
    );
  }
  // Exclusive port groups (#414) never block a connection; surface the conflict instead.
  const warnings = newExclusiveConflicts(st().nodes, edgesBefore, st().edges).map((c) =>
    exclusiveConflictMessage(c.deviceLabel, c.conflict),
  );
  return { connected: true, edgeId: edge.id, sourceHandle, targetHandle, ...(warnings.length ? { warnings } : {}) };
}

/** Install one expansion card into an empty slot. Shared by install_card and
 *  install_card_batch so the two behave identically. Fully pre-validates (device/slot
 *  exist, slot empty, card resolves the way swapCard will, family matches) before the
 *  structural swapCard, then re-reads to confirm. Throws CommandError on any failure. */
function installCardCore(p: InstallCardParams) {
  const { deviceId, slotId, cardTemplateId } = p;
  const device = requireDevice(deviceId);
  const slot = requireSlot(device, slotId);
  // Refuse to overwrite a filled slot: swapCard would replace the card and drop its
  // ports + connected connections. Make the AI remove_card first so that loss is
  // explicit, never silent.
  if (slot.cardTemplateId) {
    throw new CommandError(
      `Slot "${slotId}" already holds a card ("${slot.cardLabel ?? slot.cardTemplateId}"). ` +
        `Remove it first with remove_card, then install.`,
    );
  }
  if (!cardTemplateId) throw new CommandError("cardTemplateId is required.");
  // Resolve exactly the way swapCard will (getTemplateById over the current library
  // view + custom templates), so a card we accept is one swapCard can actually find.
  const card = getTemplateById(cardTemplateId, st().customTemplates);
  if (!card) {
    throw new CommandError(
      `No card template found for "${cardTemplateId}". Call list_slot_cards (or ` +
        `search_templates to load the full library) first.`,
    );
  }
  const compat = validateCardForSlot(slot.slotFamily, card.slotFamily);
  if (!compat.ok) throw new CommandError(compat.error);
  if (!card.id) throw new CommandError(`Card template "${cardTemplateId}" has no id and cannot be installed.`);
  st().swapCard(deviceId, slotId, card.id);
  // Confirm by re-reading the slot (swapCard returns void); guards against any
  // residual resolution mismatch rather than reporting a blind success. NOTE: this is
  // the one throw that fires AFTER swapCard (which pushes undo before mutating), so it is
  // the single exception to install_card_batch's "a failed item changes nothing" contract
  // — but it is a defensive guard against a swapCard regression, not a reachable path
  // given the pre-validation above (slot empty, card resolves, family matches). All the
  // ordinary install_card failures throw before swapCard, so a failed batch item normally
  // leaves no mutation and no undo step.
  const after = requireSlot(requireDevice(deviceId), slotId);
  if (after.cardTemplateId !== card.id) {
    throw new CommandError(`Card "${card.id}" could not be installed into slot "${slotId}".`);
  }
  return {
    deviceId,
    slotId,
    cardTemplateId: card.id,
    cardLabel: after.cardLabel,
    portIds: after.portIds,
  };
}

/** Mount one device into a rack at a U position. Shared by place_device_in_rack and
 *  place_device_in_rack_batch. Pre-checks isRackSlotAvailable (the store action does NOT)
 *  and the editor's one-rack / 2-post-rear / oversize / shelf-only rules before the
 *  structural addPlacementSmart. Throws CommandError on any failure. */
/** FACE: placing a device in a rack also puts it into that rack's box on the schematic (the room
 *  linked to the rack), stacked below what is already there; the box grows to fit. */
function placeDeviceInRackCore(p: PlaceDeviceInRackParams) {
  const result = placeDeviceInRackRaw(p);
  const rackRoomId = moveIntoRackBox(p.rackId, p.deviceId);
  return rackRoomId ? { ...result, rackRoomId } : result;
}

const RACK_BOX_PAD = 16;
/** render_schematic: longest side by default (about what Claude looks at), the size it aims
 *  for, and the most it will send. */
const RENDER_MAX_SIZE = 1600;
/** route_connections: the router counts as settled after this long without a new result. */
const ROUTE_QUIET_MS = 600;
const RENDER_MAX_BYTES = 1_000_000;
const RENDER_HARD_MAX_BYTES = 4_000_000;
const RACK_BOX_TOP = 48; // room label

function nodeSize(n: SchematicNode): { width: number; height: number } {
  const style = (n.style ?? {}) as { width?: number; height?: number };
  const room = n.type === "room";
  return {
    width: n.measured?.width ?? style.width ?? (room ? 400 : 144),
    height: n.measured?.height ?? style.height ?? (room ? 300 : 48),
  };
}

function moveIntoRackBox(rackId: string, deviceId: string): string | undefined {
  const rack = rackPages().flatMap((pg) => pg.racks).find((r) => r.id === rackId);
  const roomId = rack?.linkedRoomId;
  const box = roomId ? st().nodes.find((n) => n.id === roomId && n.type === "room") : undefined;
  const device = st().nodes.find((n) => n.id === deviceId);
  if (!box || !device) return undefined;
  if (device.parentId === box.id) return box.id;
  const children = st().nodes.filter((n) => n.parentId === box.id);
  const bottom = children.reduce((y, n) => Math.max(y, n.position.y + nodeSize(n).height), 0);
  const y = children.length ? Math.ceil((bottom + RACK_BOX_PAD) / GRID_SIZE) * GRID_SIZE : RACK_BOX_TOP;
  const dev = nodeSize(device);
  const boxSize = nodeSize(box);
  const need = {
    width: Math.max(boxSize.width, dev.width + 2 * RACK_BOX_PAD),
    height: Math.max(boxSize.height, y + dev.height + RACK_BOX_PAD),
  };
  if (need.width !== boxSize.width || need.height !== boxSize.height) st().resizeRoom(box.id, need, { skipUndo: true });
  if (!st().placeDeviceInRoom(deviceId, box.id, { x: RACK_BOX_PAD, y })) return undefined;
  arrangeRackBox(box.id);
  return box.id;
}

const snapUp = (v: number) => Math.ceil(v / GRID_SIZE) * GRID_SIZE;

function requireRoom(roomId: unknown): SchematicNode {
  const room = typeof roomId === "string" ? st().nodes.find((n) => n.id === roomId) : undefined;
  if (!room || room.type !== "room") throw new CommandError(`No room found with id "${String(roomId)}".`);
  return room;
}

function nodeSizeOf(id: string): { width: number; height: number } {
  return nodeSize(st().nodes.find((n) => n.id === id)!);
}

/** Fit a room to its content (grow or shrink), then let its parents grow where it no longer
 *  fits. No undo step of its own — callers push one first. Returns the room's new size. */
function fitRooms(roomId: string, shrink: boolean): { width: number; height: number } {
  let id: string | undefined = roomId;
  let first: { width: number; height: number } | undefined;
  while (id) {
    const current = nodeSizeOf(id);
    const fit = fitRoomSize(st().nodes, id);
    const next = id === roomId && shrink ? fit : { width: Math.max(current.width, fit.width), height: Math.max(current.height, fit.height) };
    if (next.width !== current.width || next.height !== current.height) st().resizeRoom(id, next, { skipUndo: true });
    first ??= next;
    id = st().nodes.find((n) => n.id === id)?.parentId;
  }
  return first!;
}

/** FACE: an optional px amount (margin, gap) — a number in range, rounded up to the grid. */
/** Wait for the editor's router after a change — and for it to settle: after a re-arrange it can
 *  publish an intermediate result first (positions not yet measured), and judging that one made
 *  check_layout report lines that no longer exist. */
async function settledRoutes(before: unknown, waitMs: unknown): Promise<void> {
  const deadline = Date.now() + (typeof waitMs === "number" ? Math.max(0, Math.min(waitMs, 15000)) : 6000);
  const sleep = () => new Promise((r) => setTimeout(r, 100));
  while (st().routedEdges === before && Date.now() < deadline) await sleep();
  let last = st().routedEdges;
  let quietSince = Date.now();
  while (last !== before && Date.now() - quietSince < ROUTE_QUIET_MS && Date.now() < deadline) {
    await sleep();
    if (st().routedEdges !== last) {
      last = st().routedEdges;
      quietSince = Date.now();
    }
  }
}

function validateGridAmount(value: unknown, name: string, min: number, max: number): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new CommandError(`${name} must be a number of pixels between ${min} and ${max}.`);
  }
  return Math.ceil(value / GRID_SIZE) * GRID_SIZE;
}

function withRoomMargin(nodes: SchematicNode[], roomId: string, margin: number): SchematicNode[] {
  return nodes.map((n) => (n.id === roomId ? ({ ...n, data: { ...n.data, layoutMargin: margin } } as SchematicNode) : n));
}

function roomMarginOf(roomId: string): number {
  return roomMargin(st().nodes.find((n) => n.id === roomId));
}

/** The box on the schematic shows its gear side by side by signal flow, like any room (Jean-Luc,
 *  21.11.) — the U order lives in the linked rack elevation. Fits the box; the location grows. */
function arrangeRackBox(boxId: string) {
  st().setNodePositions(arrangeRoom(st().nodes, st().edges, boxId), { skipUndo: true });
  fitRooms(boxId, true);
}

function absolutePositionOf(id: string): { x: number; y: number } {
  const byId = new Map(st().nodes.map((n) => [n.id, n] as const));
  let n = byId.get(id);
  let x = 0;
  let y = 0;
  while (n) {
    x += n.position.x;
    y += n.position.y;
    n = n.parentId ? byId.get(n.parentId) : undefined;
  }
  return { x, y };
}

function placeDeviceInRackRaw(p: PlaceDeviceInRackParams) {
  const { deviceId, rackId, uPosition, face } = p;
  const node = requireDevice(deviceId);
  const data = node.data as DeviceData;
  const { page, rack } = requireRack(rackId);
  const f = validateRackFace(face);
  if (!f.ok) throw new CommandError(f.error);
  const u = validateUPosition(uPosition);
  if (!u.ok) throw new CommandError(u.error);

  // 2-post frames have no rear face (mirrors the editor's isRackRearBlocked).
  if (f.face === "rear" && rack.rackType === "open-2post") {
    throw new CommandError(`Rack "${rackId}" is a 2-post frame, which has no rear face — use face "front".`);
  }

  // A device is placed in at most one rack at a time: the editor hides "Place in Rack"
  // once a device is placed and excludes already-placed devices from auto-fill, but the
  // store does not enforce singularity. Reject a duplicate placement explicitly.
  for (const rp of rackPages()) {
    const existing = rp.placements.find((pl) => pl.deviceNodeId === deviceId);
    if (existing) {
      throw new CommandError(
        `Device "${deviceId}" is already placed in a rack (placement "${existing.id}"). ` +
          `Remove it first with remove_device_from_rack.`,
      );
    }
  }

  const form = inferRackForm(data);
  if (form === "oversize") {
    throw new CommandError(`Device "${deviceId}" is too wide to mount in a 19" rack (oversize).`);
  }
  if (form === "shelf-only") {
    // Shelf-only gear (too small for a direct rack-mount panel) needs a shelf to sit on.
    // addPlacementSmart auto-creates a 1U shelf + the mounted placement atomically; we stamp
    // that shelf with provenance (markShelfCreatedByBridge) so remove_device_from_rack can
    // clean it up later WITHOUT risking a user-built or user-adopted shelf. addPlacementSmart
    // does no occupancy check, so pre-check the 1U the new shelf would claim.
    if (!st().isRackSlotAvailable(page.id, rackId, u.u, 1, f.face)) {
      throw new CommandError(`U${u.u} on the ${f.face} of rack "${rackId}" is occupied — no room for a shelf.`);
    }
    const res = st().addPlacementSmart(page.id, rackId, deviceId, u.u, f.face, undefined, /* createdByBridge */ true);
    if (!res.ok) {
      throw new CommandError(`Could not place device "${deviceId}" in rack "${rackId}" (${res.reason}).`);
    }
    return {
      placementId: res.placementId,
      shelfId: res.shelfId,
      rackId,
      deviceId,
      uPosition: u.u,
      face: f.face,
      form,
      // The device's physical height in U (consistent with list_racks). The auto-created shelf
      // itself claims a single U regardless of how tall the device standing on it is.
      heightU: inferRackHeightU(data),
    };
  }
  const heightU = inferRackHeightU(data);

  // addPlacementSmart does NOT check occupancy — it appends the placement unconditionally
  // (only its oversize/no-page/no-device early returns bail). So the bridge MUST pre-check
  // isRackSlotAvailable here, or two devices could be stacked into the same U range.
  let preferredHalfRackSide: "left" | "right" | undefined;
  if (form === "half") {
    // Pick the exact side that is free per the authoritative occupancy check, then pass
    // it to addPlacementSmart — its internal side heuristic is weaker (ignores multi-U
    // overlap, full-width blockers and accessories), so "either side free" alone is not
    // safe. isRackSlotAvailable(side)=true guarantees its sideTaken(side)=false, so the
    // side we pass is honored.
    const leftFree = st().isRackSlotAvailable(page.id, rackId, u.u, heightU, f.face, "left");
    const rightFree = st().isRackSlotAvailable(page.id, rackId, u.u, heightU, f.face, "right");
    preferredHalfRackSide = leftFree ? "left" : rightFree ? "right" : undefined;
    if (!preferredHalfRackSide) {
      throw new CommandError(`No free half-rack space at U${u.u} on the ${f.face} of rack "${rackId}".`);
    }
  } else {
    // full / unknown — full-width direct placement spanning heightU.
    if (!st().isRackSlotAvailable(page.id, rackId, u.u, heightU, f.face)) {
      throw new CommandError(`U${u.u}–${u.u + heightU - 1} on the ${f.face} of rack "${rackId}" is occupied or out of bounds.`);
    }
  }

  const res = st().addPlacementSmart(page.id, rackId, deviceId, u.u, f.face, preferredHalfRackSide);
  if (!res.ok) {
    throw new CommandError(`Could not place device "${deviceId}" in rack "${rackId}" (${res.reason}).`);
  }
  return {
    placementId: res.placementId,
    rackId,
    deviceId,
    uPosition: u.u,
    face: f.face,
    form,
    heightU,
    halfRackSide: preferredHalfRackSide,
  };
}

// ---------------------------------------------------------------------------
// Command handlers — each returns a JSON-serializable result or throws CommandError.
// ---------------------------------------------------------------------------
export const handlers: Record<CommandType, (params: Record<string, unknown>) => unknown | Promise<unknown>> = {
  // --- FACE: device templates (SPEC-device-template.md) ---------------------------
  get_device_template: (params) => {
    const { templateId } = (params ?? {}) as unknown as GetDeviceTemplateParams;
    const template = findKnownTemplate(templateId);
    if (!template) throw new CommandError(`No template found for "${templateId}". Use search_templates first.`);
    const key = templateKeyOf(template);
    const own = st().customTemplates.some((t) => templateKeyOf(t) === key);
    const meta = st().libraryMeta[key];
    const stored: StoredIn | "library" = meta ? "odoo" : own ? "browser" : "library";
    return {
      templateId: key,
      stored,
      version: meta?.version ?? template.version ?? null,
      productId: meta?.productId ?? null,
      productName: meta?.productName ?? null,
      template,
    };
  },

  create_device_template: async (params) => {
    const p = (params ?? {}) as Record<string, unknown>;
    let base: DeviceTemplate | undefined;
    if (p.baseTemplateId !== undefined) {
      base = findKnownTemplate(p.baseTemplateId);
      if (!base) throw new CommandError(`No template found for baseTemplateId "${String(p.baseTemplateId)}". Use search_templates first.`);
    }
    const parsed = parseTemplateInput(p, { mode: "create", base: base as unknown as Record<string, unknown> | undefined });
    if ("error" in parsed) throw new CommandError(parsed.error);
    const productId = productIdParam(p.productId, false) ?? undefined;
    if (productId !== undefined && !claudeWritesToOdoo()) {
      throw new CommandError("productId needs the central library in Odoo, which this tab is not signed in to.");
    }

    if (p.allowDuplicate !== true) {
      const wanted = modelKey(parsed.template);
      const same = wanted ? knownTemplates().filter((t) => modelKey(t) === wanted) : [];
      if (same.length) {
        throw new CommandError(
          `A template for this maker and model exists already: ${same.map((t) => `${templateKeyOf(t)} („${t.label}“)`).join(", ")}. ` +
            "Use it, change it with update_device_template, or pass allowDuplicate: true if the user wants a second one.",
        );
      }
    }

    const taken = new Set(knownTemplates().map(templateKeyOf));
    let id = `custom-${Date.now()}`;
    for (let n = 2; taken.has(id); n++) id = `custom-${Date.now()}-${n}`;
    const template = { ...parsed.template, id } as unknown as DeviceTemplate;

    let result: Awaited<ReturnType<typeof createTemplateForClaude>>;
    try {
      result = await createTemplateForClaude(template, productId);
    } catch (err) {
      throw libraryError(err);
    }
    return {
      templateId: id,
      version: result.entry?.version ?? null,
      stored: result.stored,
      label: template.label,
      deviceType: template.deviceType,
      ...(base ? { basedOn: templateKeyOf(base) } : {}),
      ...(result.entry?.productName ? { productName: result.entry.productName } : {}),
      ports: templatePortSummary(template),
    };
  },

  update_devices_from_template: (params) => {
    const p = (params ?? {}) as unknown as UpdateDevicesFromTemplateParams;
    const s = st();
    const templateIds = new Set<string>();
    if (p.templateId !== undefined) templateIds.add(String(p.templateId));
    for (const id of p.deviceIds ?? []) {
      const node = requireDevice(id);
      const tid = (node.data as DeviceData).templateId;
      if (!tid) throw new CommandError(`Device "${id}" was not placed from a template, so there is nothing to update it from.`);
      templateIds.add(tid);
    }
    if (templateIds.size === 0) throw new CommandError("Pass templateId or deviceIds.");
    const results = [...templateIds].map((templateId) => {
      const template = getTemplateById(templateId, s.customTemplates);
      if (!template) throw new CommandError(`No template "${templateId}" — search_templates first.`);
      // What changes, worked out before applying, so the answer can say it per device.
      const live = st();
      const devices = live.nodes
        .filter((n) => n.type === "device" && (n.data as DeviceData).templateId === templateId)
        .map((n) => {
          const { preview } = syncDeviceWithTemplate(n.data as DeviceData, template, n.id, live.edges);
          return {
            deviceId: n.id,
            label: (n.data as DeviceData).label,
            portsAdded: preview.portsAdded.map((pt) => pt.label),
            portsRemoved: preview.portsRemovedSafe.map((pt) => pt.label),
            // Ports the template no longer has but a connection still uses: kept, for the user to clean up.
            portsKeptForConnections: preview.portsOrphanedWithEdges.map((pt) => pt.label),
          };
        });
      const { updated } = devices.length > 0 ? live.propagateTemplateToInstances(templateId, template) : { updated: 0 };
      return { templateId, label: template.label, updated, devices };
    });
    return { results };
  },

  update_device_template: async (params) => {
    const p = (params ?? {}) as Record<string, unknown>;
    const templateId = p.templateId;
    const current = findKnownTemplate(templateId);
    if (!current) throw new CommandError(`No template found for "${String(templateId)}". Use search_templates first.`);
    if (!st().customTemplates.some((t) => templateKeyOf(t) === templateId)) {
      throw new CommandError(
        `"${String(templateId)}" belongs to the built-in or community library and cannot be changed. ` +
          "Make your own from it with create_device_template and baseTemplateId instead.",
      );
    }
    const key = String(templateId);
    const central = isCentral(key);
    const productId = productIdParam(p.productId, true);
    const parsed = parseTemplateInput(p, { mode: "update", base: current as unknown as Record<string, unknown> });
    if ("error" in parsed) throw new CommandError(parsed.error);

    const before = current as unknown as Record<string, unknown>;
    const after = parsed.template;
    const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
      (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]),
    );
    if (!changed.length && productId === undefined) throw new CommandError("Nothing to change: pass the fields to change.");
    if (productId !== undefined && !central) {
      throw new CommandError("productId needs a template in the central library in Odoo; this one is only in this browser.");
    }
    if (changed.length && central && !Number.isInteger(p.baseVersion)) {
      throw new CommandError("baseVersion is required for a template in the central library — call get_device_template first and pass its version.");
    }

    let result: Awaited<ReturnType<typeof updateTemplateForClaude>>;
    try {
      result = await updateTemplateForClaude(
        key,
        changed.length ? (after as unknown as DeviceTemplate) : undefined,
        changed.length ? (p.baseVersion as number) : undefined,
        productId,
      );
    } catch (err) {
      throw libraryError(err);
    }
    return {
      templateId: key,
      version: result.entry?.version ?? null,
      stored: result.stored,
      changed: productId !== undefined ? [...changed, "productId"] : changed,
      ...(result.entry ? { productName: result.entry.productName } : {}),
      addedPorts: parsed.addedPorts,
      removedPorts: parsed.removedPorts,
      connectedInOpenDrawing: portsWiredInDrawing(key, parsed.removedPorts),
      note: "Devices already placed keep their old version; the editor shows them as out of date and offers the update.",
    };
  },

  get_schematic: () => {
    const devices = deviceNodes().map((n) => {
      const d = n.data as DeviceData;
      return {
        nodeId: n.id,
        label: d.label,
        deviceType: d.deviceType,
        manufacturer: d.manufacturer,
        position: n.position,
        parentId: n.parentId,
        canvas: canvasRect(n),
        slotCount: (d.slots ?? []).length,
        ports: (d.ports ?? []).map(portSummary),
      };
    });
    const connections = st().edges.map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle,
      target: e.target,
      targetHandle: e.targetHandle,
    }));
    const rooms = st().nodes.filter((n) => n.type === "room").map((n) => ({ ...roomSummary(n), canvas: canvasRect(n) }));
    const notes = st().nodes.filter((n) => n.type === "note").map(noteSummary);
    return {
      schematicName: st().schematicName,
      deviceCount: devices.length,
      connectionCount: connections.length,
      roomCount: rooms.length,
      noteCount: notes.length,
      devices,
      connections,
      rooms,
      notes,
    };
  },

  list_devices: () =>
    deviceNodes().map((n) => {
      const d = n.data as DeviceData;
      return {
        nodeId: n.id,
        label: d.label,
        deviceType: d.deviceType,
        manufacturer: d.manufacturer,
        modelNumber: d.modelNumber,
        position: n.position,
        parentId: n.parentId,
      };
    }),

  get_device: (params) => {
    const { nodeId } = params as unknown as GetDeviceParams;
    const node = requireDevice(nodeId);
    const d = node.data as DeviceData;
    return {
      nodeId: node.id,
      label: d.label,
      shortName: d.shortName,
      deviceType: d.deviceType,
      manufacturer: d.manufacturer,
      modelNumber: d.modelNumber,
      position: node.position,
      parentId: node.parentId,
      ports: (d.ports ?? []).map(portSummary),
      slots: (d.slots ?? []).map(slotSummary),
    };
  },

  search_templates: async (params) => {
    const { query, limit } = params as unknown as SearchTemplatesParams;
    const q = (query ?? "").trim().toLowerCase();
    const list = await allTemplates();
    const scored = list.filter((t) => {
      if (!q) return true;
      const hay = [t.label, t.deviceType, t.manufacturer, t.modelNumber, ...(t.searchTerms ?? [])]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
    return scored.slice(0, Math.max(1, Math.min(limit ?? 25, 100))).map((t) => ({
      templateId: t.id ?? t.deviceType,
      label: t.label,
      deviceType: t.deviceType,
      manufacturer: t.manufacturer,
      portCount: (t.ports ?? []).length,
    }));
  },

  add_device: async (params) => {
    return addDeviceCore(params as unknown as AddDeviceParams, await allTemplates());
  },

  set_device_property: (params) => {
    const { nodeId, properties } = params as unknown as SetDevicePropertyParams;
    requireDevice(nodeId);
    if (!properties || typeof properties !== "object") {
      throw new CommandError("properties must be an object.");
    }
    const { label, shortName, patch, applied, rejected } = classifyDeviceProperties(properties);
    if (applied.length === 0) {
      throw new CommandError(
        `No editable fields. Rejected (not allowed in Beta): ${rejected.join(", ")}.`,
      );
    }
    if (label !== undefined) st().updateDeviceLabel(nodeId, label);
    if (shortName !== undefined) st().updateDeviceShortName(nodeId, shortName);
    if (Object.keys(patch).length > 0) st().patchDeviceData(nodeId, patch as Partial<DeviceData>);
    return { nodeId, applied, rejected };
  },

  connect_devices: (params) => connectDevicesCore(params as unknown as ConnectDevicesParams),

  delete_device: (params) => {
    const { nodeId } = params as unknown as DeleteDeviceParams;
    requireDevice(nodeId);
    st().deleteNode(nodeId);
    return { deleted: true, nodeId };
  },

  move_device: (params) => {
    const { nodeId, x, y } = params as unknown as MoveDeviceParams;
    requireDevice(nodeId);
    const pos = validatePosition(x, y);
    if (!pos.ok) throw new CommandError(pos.error);
    st().moveDevice(nodeId, pos.position);
    return { nodeId, position: pos.position };
  },

  delete_connection: (params) => {
    const { connectionId } = params as unknown as DeleteConnectionParams;
    if (!connectionId) throw new CommandError("connectionId is required.");
    const plan = planConnectionRemoval(st().edges, connectionId);
    if (!plan.ok) throw new CommandError(plan.error);
    const { removedStubLinks, removedHiddenAdapters } = st().deleteConnection(plan.removeId);
    // Deleting one half of a stubbed connection takes the other half and both stub
    // labels with it (#318), and a connection through a hidden adapter takes the adapter
    // and its other leg (#426) — say so, rather than reporting only the requested id back.
    return {
      deleted: true,
      connectionId,
      ...(removedStubLinks > 0 ? { cascadedStubConnection: true } : {}),
      ...(removedHiddenAdapters ? { cascadedAdapter: true } : {}),
    };
  },

  add_devices: async (params) => {
    const { devices } = (params ?? {}) as unknown as AddDevicesParams;
    // One template fetch for the whole batch (allTemplates() is cached anyway).
    const templates = await allTemplates();
    const outcome = runBatch(devices, MAX_BATCH_ITEMS, (spec: AddDeviceParams) =>
      addDeviceCore(spec, templates),
    );
    if (!outcome.ok) throw new CommandError(outcome.error);
    return { results: outcome.results, succeeded: outcome.succeeded, failed: outcome.failed };
  },

  connect_devices_batch: (params) => {
    const { connections } = (params ?? {}) as unknown as ConnectDevicesBatchParams;
    const outcome = runBatch(connections, MAX_BATCH_ITEMS, (c: ConnectDevicesParams) =>
      connectDevicesCore(c),
    );
    if (!outcome.ok) throw new CommandError(outcome.error);
    return { results: outcome.results, succeeded: outcome.succeeded, failed: outcome.failed };
  },

  create_room: (params) => {
    const { label, x, y, width, height, parentRoomId } = params as unknown as CreateRoomParams;
    if (typeof label !== "string" || label.trim() === "") {
      throw new CommandError("label is required (a non-empty room name).");
    }
    const pos = validatePosition(x, y);
    if (!pos.ok) throw new CommandError(pos.error);
    const size = validateRoomSize(width, height);
    if (!size.ok) throw new CommandError(size.error);
    let parentAbs: { x: number; y: number } | undefined;
    if (parentRoomId !== undefined) {
      const parent = st().nodes.find((n) => n.id === parentRoomId);
      if (!parent || parent.type !== "room") throw new CommandError(`No room found with id "${parentRoomId}".`);
      parentAbs = absolutePositionOf(parentRoomId);
    }
    const absPos = parentAbs ? { x: parentAbs.x + pos.position.x, y: parentAbs.y + pos.position.y } : pos.position;
    const beforeRooms = new Set(st().nodes.filter((n) => n.type === "room").map((n) => n.id));
    const beforeParents = new Map(deviceNodes().map((n) => [n.id, n.parentId] as const));
    st().addRoom(label, absPos, size.size);
    let room = st().nodes.find((n) => n.type === "room" && !beforeRooms.has(n.id));
    if (!room) throw new CommandError("Room was not created (no new room node appeared).");
    if (parentRoomId !== undefined) {
      // Nesting follows geometry (reparentNode), exactly as when the user drops a room into another.
      st().reparentNode(room.id, absPos, { skipUndo: true });
      room = st().nodes.find((n) => n.id === room!.id)!;
      if (room.parentId !== parentRoomId) {
        st().undo(); // takes back addRoom (one undo step) — nothing is left behind
        throw new CommandError(
          `The room does not fit inside "${parentRoomId}" at (${pos.position.x}, ${pos.position.y}) — make the parent larger (fit_room) or the room smaller.`,
        );
      }
    }
    // addRoom runs reparentAllDevices, which pulls any existing devices that now fall
    // inside the new room into it (and rewrites their coords to room-relative). Report
    // those so the caller knows those devices' positions changed (re-read via get_device
    // / get_schematic before using their old coordinates).
    const absorbedDeviceIds = deviceNodes()
      .filter((n) => n.parentId === room.id && beforeParents.get(n.id) !== room.id)
      .map((n) => n.id);
    return {
      roomId: room.id,
      label: (room.data as { label?: string }).label ?? label,
      parentRoomId: room.parentId,
      position: pos.position,
      size: { width: size.size?.width ?? 400, height: size.size?.height ?? 300 },
      absorbedDeviceIds,
    };
  },

  place_device_in_room: (params) => {
    const { deviceId, roomId, x, y } = params as unknown as PlaceDeviceInRoomParams;
    requireDevice(deviceId);
    const room = st().nodes.find((n) => n.id === roomId);
    if (!room) throw new CommandError(`No room found with id "${roomId}".`);
    if (room.type !== "room") throw new CommandError(`Node "${roomId}" is not a room.`);
    let rel = { x: 16, y: 16 };
    if (x !== undefined || y !== undefined) {
      const pos = validatePosition(x, y);
      if (!pos.ok) throw new CommandError(pos.error);
      rel = pos.position;
    }
    // FACE: a spot inside the room but a device too big for it (a 30-port switch in a fresh room)
    // lets the room grow first — refusing would leave the device outside every room.
    const roomSize = nodeSize(room);
    const devSize = nodeSize(requireDevice(deviceId));
    if (rel.x >= 0 && rel.y >= 0 && rel.x < roomSize.width && rel.y < roomSize.height) {
      const need = {
        width: Math.max(roomSize.width, snapUp(rel.x + devSize.width + RACK_BOX_PAD)),
        height: Math.max(roomSize.height, snapUp(rel.y + devSize.height + RACK_BOX_PAD)),
      };
      if (need.width !== roomSize.width || need.height !== roomSize.height) {
        st().resizeRoom(roomId, need);
        fitRooms(roomId, false);
      }
    }
    // The store action is atomic and returns whether it actually committed: it mutates
    // only if the device's center lands inside the requested room, otherwise it changes
    // nothing. Gate on that boolean (NOT a parentId read-back, which can't tell a
    // rejected placement of an already-in-this-room device from a real one).
    const placed = st().placeDeviceInRoom(deviceId, roomId, rel);
    if (!placed) {
      const after = st().nodes.find((n) => n.id === deviceId);
      throw new CommandError(
        `Device "${deviceId}" could not be placed in room "${roomId}": at the given position ` +
          `(${rel.x}, ${rel.y} relative to the room) its center falls outside the room or inside a ` +
          `nested room (current parent: ${after?.parentId ?? "none"}). Adjust x/y or enlarge the room.`,
      );
    }
    return { nodeId: deviceId, roomId, position: rel };
  },

  add_note: (params) => {
    const { text, x, y } = params as unknown as AddNoteParams;
    if (typeof text !== "string" || text.trim() === "") {
      throw new CommandError("text is required (a non-empty note).");
    }
    const pos = validatePosition(x, y);
    if (!pos.ok) throw new CommandError(pos.error);
    // No store action returns the new note's id, and addNote/updateNoteHtml are two
    // calls — but only addNote pushes undo, so the pair is a single undo step. Snapshot
    // ids, create the (empty) note, then set its escaped HTML on the new node.
    const before = new Set(st().nodes.map((n) => n.id));
    st().addNote(pos.position);
    const note = st().nodes.find((n) => n.type === "note" && !before.has(n.id));
    if (!note) throw new CommandError("Note was not created (no new note node appeared).");
    st().updateNoteHtml(note.id, noteTextToHtml(text));
    return { noteId: note.id, text, position: pos.position };
  },

  list_slot_cards: (params) => {
    const { deviceId, slotId } = params as unknown as ListSlotCardsParams;
    const device = requireDevice(deviceId);
    const slot = requireSlot(device, slotId);
    if (!slot.slotFamily) return { slotId, slotFamily: undefined, cards: [] };
    // Reads the current library view (live-library cache if warmed by an earlier
    // search_templates call, plus the bundled floor) and this schematic's custom
    // templates — the same view install_card resolves against. Only cards with a real
    // template id are returned: install_card resolves by id, so an id-less card could
    // be listed but not installed (kept consistent here).
    // Known minor limitation: if a custom template reuses a library card's id,
    // install_card's getTemplateById prefers the library copy, so the listed-vs-
    // installed card could differ. This can't corrupt state — install_card re-checks
    // the slot family and re-reads the slot, so a wrong-family resolution just rejects.
    const cards = getCardsByFamily(slot.slotFamily, st().customTemplates)
      .filter((t) => Boolean(t.id))
      .map((t) => ({
        templateId: t.id!,
        label: t.label,
        manufacturer: t.manufacturer,
        modelNumber: t.modelNumber,
      }));
    return { slotId, slotFamily: slot.slotFamily, cards };
  },

  install_card: (params) => installCardCore((params ?? {}) as unknown as InstallCardParams),

  install_card_batch: (params) => {
    const { installs } = (params ?? {}) as unknown as InstallCardBatchParams;
    const outcome = runBatch(installs, MAX_BATCH_ITEMS, (p: InstallCardParams) => installCardCore(p));
    if (!outcome.ok) throw new CommandError(outcome.error);
    return { results: outcome.results, succeeded: outcome.succeeded, failed: outcome.failed };
  },

  remove_card: (params) => {
    const { deviceId, slotId } = params as unknown as RemoveCardParams;
    const device = requireDevice(deviceId);
    const slot = requireSlot(device, slotId);
    // Empty slot -> nothing to remove. Reject WITHOUT calling swapCard, which would
    // push an empty undo step and rebuild the (already-empty) slot for no reason.
    if (!slot.cardTemplateId) {
      throw new CommandError(`Slot "${slotId}" is already empty.`);
    }
    st().swapCard(deviceId, slotId, null);
    const after = requireSlot(requireDevice(deviceId), slotId);
    if (after.cardTemplateId) {
      throw new CommandError(`Card could not be removed from slot "${slotId}".`);
    }
    return { deviceId, slotId, emptied: true };
  },

  list_racks: () => {
    const pages = rackPages().map((page) => ({
      pageId: page.id,
      label: page.label,
      racks: page.racks.map((r) => ({
        rackId: r.id,
        label: r.label,
        rackType: r.rackType,
        heightU: r.heightU,
        depthMm: r.depthMm,
        widthClass: r.widthClass,
        placements: page.placements.filter((pl) => pl.rackId === r.id).map(rackPlacementSummary),
        // Accessories (shelves, blank/vent panels, etc.) also occupy U positions, so list
        // them too — otherwise a U that's blocked by, say, a shelf would look free here and
        // place_device_in_rack would reject it for no visible reason.
        accessories: page.accessories
          .filter((a) => a.rackId === r.id)
          // createdByBridge: this shelf was auto-created by the bridge and not yet adopted by
          // the user, so remove_device_from_rack will clean it up with its device.
          .map((a) => ({ accessoryId: a.id, type: a.type, label: a.label, uPosition: a.uPosition, heightU: a.heightU, createdByBridge: !!a.bridgeCreatedForPlacementId })),
      })),
    }));
    return { pageCount: pages.length, pages };
  },

  create_rack: (params) => {
    const { label, heightU, rackType, depthMm, pageId, pageLabel } = params as unknown as CreateRackParams;
    const spec = validateRackSpec(rackType, heightU, depthMm);
    if (!spec.ok) throw new CommandError(spec.error);
    const rackLabel = typeof label === "string" && label.trim() !== "" ? label.trim() : "Rack";

    // Resolve the target page. An explicit pageId must already exist; otherwise create a
    // fresh rack page. (Creating a page here is a second undo step — addRackPage and
    // addRack each push undo — but that only happens on the first rack; coalescing would
    // need a store change, out of scope.)
    let targetPageId: string;
    let createdPage = false;
    if (pageId !== undefined) {
      // Fail on zero or multiple matches rather than guessing — addRack applies through
      // mapElevationPage, which would write to EVERY page sharing this id (same fail-on-
      // ambiguity rule as requireRack / requirePlacement).
      const matches = rackPages().filter((p) => p.id === pageId);
      if (matches.length === 0) {
        throw new CommandError(`No rack-elevation page found with id "${pageId}". Call list_racks, or omit pageId to create one.`);
      }
      if (matches.length > 1) {
        throw new CommandError(`Page id "${pageId}" is ambiguous (matches ${matches.length} pages).`);
      }
      targetPageId = pageId;
    } else {
      const newLabel = typeof pageLabel === "string" && pageLabel.trim() !== "" ? pageLabel.trim() : "Rack Elevation";
      targetPageId = st().addRackPage(newLabel);
      createdPage = true;
    }

    // New rack x-position follows the editor: PAGE-LOCAL rack count * 400 (a new page
    // starts at 0).
    const page = rackPages().find((p) => p.id === targetPageId)!;
    const position = { x: page.racks.length * 400, y: 0 };

    const rackId = st().addRack(targetPageId, {
      label: rackLabel,
      rackType: spec.rackType,
      heightU: spec.heightU,
      depthMm: spec.depthMm,
      widthClass: "19in",
      position,
    });
    return {
      pageId: targetPageId,
      rackId,
      label: rackLabel,
      rackType: spec.rackType,
      heightU: spec.heightU,
      depthMm: spec.depthMm,
      createdPage,
    };
  },

  place_device_in_rack: (params) => placeDeviceInRackCore((params ?? {}) as unknown as PlaceDeviceInRackParams),

  place_device_in_rack_batch: (params) => {
    const { placements } = (params ?? {}) as unknown as PlaceDeviceInRackBatchParams;
    const outcome = runBatch(placements, MAX_BATCH_ITEMS, (p: PlaceDeviceInRackParams) => placeDeviceInRackCore(p));
    if (!outcome.ok) throw new CommandError(outcome.error);
    return { results: outcome.results, succeeded: outcome.succeeded, failed: outcome.failed };
  },

  remove_device_from_rack: (params) => {
    const { placementId } = params as unknown as RemoveDeviceFromRackParams;
    if (!placementId) throw new CommandError("placementId is required.");
    const { page, placement } = requirePlacement(placementId);
    // If this device sits on a shelf the bridge auto-created FOR THIS placement, and the user
    // hasn't adopted that shelf, clean it up along with the device (one undo step). The shelf
    // is removed ONLY when ALL hold: the placement is shelf-mounted; the shelf still exists;
    // its provenance is still bound to THIS exact placement (any user edit / second occupant /
    // page-duplication clears the binding); and this placement is the shelf's sole occupant.
    // Anything else → remove just the placement, never touching a user/adopted shelf.
    const shelfId = placement.mountedOnShelfId;
    if (shelfId) {
      const shelf = page.accessories.find((a) => a.id === shelfId);
      const otherOccupants = page.placements.filter((pl) => pl.mountedOnShelfId === shelfId && pl.id !== placementId);
      if (shelf && shelf.bridgeCreatedForPlacementId === placementId && otherOccupants.length === 0) {
        st().removeRackAccessoryWithOccupants(page.id, shelfId);
        return { removed: true, placementId, removedShelfId: shelfId };
      }
    }
    // Remove only the placement (one undo step). The device stays on the schematic.
    st().removeRackPlacement(page.id, placementId);
    return { removed: true, placementId };
  },

  update_note: (params) => {
    const { noteId, text } = params as unknown as UpdateNoteParams;
    requireNote(noteId);
    if (typeof text !== "string" || text.trim() === "") {
      throw new CommandError("text is required (a non-empty note).");
    }
    const html = noteTextToHtml(text);
    const current = (requireNote(noteId).data as { html?: string }).html ?? "";
    // No-op when the content is unchanged — updateNoteHtml does not guard identical writes,
    // and pushSnapshot() would otherwise add an empty undo step (the editor's own commit
    // path is likewise gated on `html !== data.html`).
    if (html === current) {
      return { noteId, text, changed: false };
    }
    // pushSnapshot() makes this a single undo step (updateNoteHtml itself does not push undo,
    // because the editor calls it on every keystroke and snapshots separately). Text is
    // XSS-safe via the same noteTextToHtml path add_note uses.
    st().pushSnapshot();
    st().updateNoteHtml(noteId, html);
    return { noteId, text, changed: true };
  },

  delete_note: (params) => {
    const { noteId } = params as unknown as DeleteNoteParams;
    requireNote(noteId);
    // deleteNode selects only this note and routes through removeSelected (undoable, full
    // cleanup). Notes have no ports/edges/children, so nothing cascades. delete_device uses
    // the same path.
    st().deleteNode(noteId);
    return { deleted: true, noteId };
  },

  // ── Coverage areas: what a camera sees, what a detector reaches ──

  set_floorplan_coverage: (params) => {
    const p = (params ?? {}) as unknown as SetFloorplanCoverageParams;
    const page = requireFloorplan(p.pageId);
    const num = (v: unknown, name: string, min: number, max: number): number => {
      if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new CommandError(`${name} must be a number from ${min} to ${max}.`);
      return v;
    };

    // Which area: a named one, the one on a symbol, or a new free-standing one.
    let existing: FloorplanCoverage | undefined;
    let symbol: FloorplanSymbol | undefined;
    if (p.coverageId !== undefined) {
      existing = requireCoverage(page, p.coverageId);
    } else if (p.symbolId !== undefined) {
      symbol = requireSymbol(page, p.symbolId);
      const onSymbol = (page.coverages ?? []).filter((c) => c.symbolId === symbol!.id);
      if (onSymbol.length > 1) throw new CommandError(`Symbol "${symbol.id}" carries ${onSymbol.length} coverage areas (${onSymbol.map((c) => c.id).join(", ")}). Pass coverageId to say which.`);
      existing = onSymbol[0];
    } else if (p.xM === undefined || p.yM === undefined) {
      throw new CommandError("Say which area: coverageId, or symbolId for the area on a device symbol, or xM and yM for a new free-standing area.");
    }
    const anchored = Boolean(existing ? existing.symbolId && page.symbols.some((s) => s.id === existing!.symbolId) : symbol);

    const patch: Partial<Omit<FloorplanCoverage, "id">> = {};
    if (p.shape !== undefined) {
      if (!(COVERAGE_SHAPES_WIRE as readonly string[]).includes(p.shape)) throw new CommandError(`shape must be one of ${COVERAGE_SHAPES_WIRE.join(", ")}.`);
      patch.shape = p.shape;
    }
    if (p.apertureDeg !== undefined) patch.apertureDeg = num(p.apertureDeg, "apertureDeg", 1, 360);
    if (p.widthM !== undefined) patch.widthM = num(p.widthM, "widthM", 0.1, COVERAGE_MAX_RANGE_M);
    // Direction. A free-standing area carries its own. An area on a symbol looks where its
    // device faces plus an offset, and aiming it turns the device — as dragging the aim dot
    // does in the editor, so the camera on the sheet points where it looks.
    const anchorSymbol = anchored ? (symbol ?? page.symbols.find((s) => s.id === existing!.symbolId)) : undefined;
    let turnSymbolTo: number | undefined;
    if (p.offsetDeg !== undefined) {
      if (!anchored) throw new CommandError("offsetDeg is for an area on a symbol; a free-standing area takes rotationDeg alone.");
      patch.rotationDeg = num(p.offsetDeg, "offsetDeg", -360, 360) || undefined;
    }
    if (p.rotationDeg !== undefined) {
      const direction = num(p.rotationDeg, "rotationDeg", -360, 360);
      if (anchored) {
        const offset = p.offsetDeg !== undefined ? (patch.rotationDeg ?? 0) : (existing?.rotationDeg ?? 0);
        turnSymbolTo = normalizeFacing(direction - offset);
      } else {
        patch.rotationDeg = direction;
      }
    }
    if (p.rangeM !== undefined && p.optics !== undefined) {
      throw new CommandError("Pass rangeM or optics, not both: with optics the reach is computed from the lens, a typed rangeM replaces the lens.");
    }
    if (p.rangeM !== undefined) {
      patch.rangeM = num(p.rangeM, "rangeM", COVERAGE_MIN_RANGE_M, COVERAGE_MAX_RANGE_M);
      // A typed reach is only drawn without optics, so it takes their place.
      patch.optics = undefined;
    }
    if (p.optics !== undefined) {
      if (typeof p.optics !== "object" || p.optics === null) throw new CommandError("optics must be { megapixels, dori?, aspectRatio? }.");
      const dori = p.optics.dori ?? existing?.optics?.dori ?? DEFAULT_DORI_LEVEL;
      if (!(DORI_LEVELS_WIRE as readonly string[]).includes(dori)) throw new CommandError(`optics.dori must be one of ${DORI_LEVELS_WIRE.join(", ")}.`);
      patch.optics = {
        megapixels: num(p.optics.megapixels, "optics.megapixels", 0.1, 200),
        dori,
        aspectRatio: p.optics.aspectRatio !== undefined
          ? num(p.optics.aspectRatio, "optics.aspectRatio", 0.2, 5)
          : existing?.optics?.aspectRatio ?? DEFAULT_COVERAGE_ASPECT_RATIO,
      };
    }
    if (p.xM !== undefined || p.yM !== undefined) {
      if (anchored) throw new CommandError("This area follows its symbol — move the symbol (update_floorplan_symbol) or turn the area with rotationDeg.");
      const current = existing ? paperToRealM(page, existing.positionMm) : { xM: p.xM as number, yM: p.yM as number };
      const pos = validateRealPosition(p.xM ?? current.xM, p.yM ?? current.yM);
      if (!pos.ok) throw new CommandError(pos.error);
      patch.positionMm = realMToPaper(page, pos.xM, pos.yM);
    }
    if (p.label === null) { patch.label = undefined; patch.ownLabel = undefined; }
    else if (p.label !== undefined) { patch.label = requireText(p.label, "label"); patch.ownLabel = true; }
    if (p.hidden !== undefined) patch.hidden = p.hidden ? true : undefined;

    let coverageId: string;
    if (turnSymbolTo !== undefined && anchorSymbol) {
      st().updateFloorplanSymbol(page.id, anchorSymbol.id, { rotationDeg: turnSymbolTo });
    }
    if (existing) {
      if (Object.keys(patch).length === 0 && turnSymbolTo === undefined) throw new CommandError("Nothing to update — pass at least one property of the area.");
      // A detector's lens has no zoom: what its model states is not for the plan to change.
      const fixed = fixedDetectionOf(existing, page, st().nodes, st().customTemplates, speakerDeviceLookup(st()));
      const touchesFixed = patch.shape !== undefined || patch.apertureDeg !== undefined || patch.widthM !== undefined
        || (fixesRange(fixed) && patch.rangeM !== undefined) || (Boolean(fixed?.lens) && "optics" in patch);
      if (fixed && touchesFixed) {
        const opticsWanted = "optics" in patch ? patch.optics : existing.optics;
        const wanted = {
          shape: patch.shape ?? existing.shape,
          apertureDeg: patch.apertureDeg ?? existing.apertureDeg,
          widthM: patch.widthM ?? existing.widthM,
          rangeM: patch.rangeM ?? existing.rangeM,
          // The purpose (DORI) is the plan's; only the sensor is the lens's.
          optics: opticsWanted,
        };
        if (!matchesDetection(wanted, fixed)) {
          const is = fixed.lens
            ? `${fixed.apertureDeg}° fixed lens, ${fixed.lens.megapixels} MP`
            : fixed.shape === "sector" ? `sector, ${fixed.apertureDeg}°` : fixed.shape === "rect" ? `rect, ${fixed.widthM} m wide` : fixed.shape;
          const reach = fixesRange(fixed) ? `, ${fixed.rangeM} m` : "";
          const free = fixed.lens ? "The DORI level, direction, colour and caption can be changed." : fixesRange(fixed) ? "Direction, colour and caption can be changed." : "rangeM, direction, colour and caption can be changed.";
          throw new CommandError(`This area is fixed by its device (${is}${reach}) — the model has no zoom or setting for it. ${free}`);
        }
      }
      // A shape that needs a measure the old one did not carry gets the default one.
      const shape = patch.shape ?? existing.shape;
      if (shape === "rect" && patch.widthM === undefined && existing.widthM === undefined) patch.widthM = DEFAULT_COVERAGE_WIDTH_M;
      if (Object.keys(patch).length > 0) st().updateFloorplanCoverage(page.id, existing.id, patch);
      coverageId = existing.id;
    } else {
      const deviceNode = symbol?.deviceNodeId ? st().nodes.find((n) => n.id === symbol!.deviceNodeId) : undefined;
      const deviceData = deviceNode?.data as DeviceData | undefined;
      const deviceType = deviceData?.deviceType;
      // A detector whose model states its reach starts from the datasheet, as on the plan.
      const template = symbol && deviceData?.templateId ? getTemplateById(deviceData.templateId, st().customTemplates) : undefined;
      const detection = template?.detection;
      const lens = template?.cameraLens;
      // A camera starts with a lens, anything else with a reach in metres; an explicit
      // shape other than the wedge starts from that shape's own defaults.
      const base = patch.shape && patch.shape !== "sector" ? defaultCoverage(patch.shape) : defaultCoverageForDevice(symbol ? deviceType : undefined, { detection, lens });
      const start = "optics" in patch ? { ...base, optics: undefined } : base;
      coverageId = st().addFloorplanCoverage(page.id, {
        ...start,
        ...patch,
        ...(symbol ? { symbolId: symbol.id, groupId: symbol.groupId, positionMm: { ...symbol.positionMm } } : {}),
      });
    }
    const live = requireFloorplan(page.id);
    const saved = requireCoverage(live, coverageId);
    return { ...coverageSummary(live, saved), ...(saved.symbolId ? {} : paperToRealM(live, saved.positionMm)) };
  },

  // ── Displays: true size on the plan, viewing distances after AVIXA ──

  set_floorplan_display: (params) => {
    const p = (params ?? {}) as unknown as SetFloorplanDisplayParams;
    const page = requireFloorplan(p.pageId);
    const symbol = requireSymbol(page, p.symbolId);
    const onSymbol = (page.projections ?? []).filter((pr) => pr.symbolId === symbol.id);
    if (onSymbol.some((pr) => pr.kind !== "display")) {
      throw new CommandError(`Symbol "${symbol.id}" carries a projector's projection — a symbol is a projector or a display, not both.`);
    }
    const existing = onSymbol[0];
    const num = (v: unknown, name: string, min: number, max: number): number => {
      if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new CommandError(`${name} must be a number from ${min} to ${max}.`);
      return v;
    };

    // Size: a diagonal in a format, or width and height typed for a wall.
    const base = existing ?? defaultDisplayFor(symbol);
    let sized: Pick<FloorplanProjection, "aspect" | "widthM" | "heightM" | "lockWidth" | "lockHeight"> | undefined;
    const typed = p.widthM !== undefined || p.heightM !== undefined;
    if (typed && p.diagonalIn !== undefined) throw new CommandError("Pass diagonalIn or widthM and heightM, not both.");
    if (p.aspect !== undefined && !/^\s*[\d.]+\s*[:/x]\s*[\d.]+\s*$/.test(String(p.aspect))) throw new CommandError('aspect must look like "16:9".');
    if (typed) {
      if (p.widthM === undefined || p.heightM === undefined) throw new CommandError("widthM and heightM belong together — pass both.");
      sized = {
        aspect: p.aspect ?? base.aspect,
        widthM: num(p.widthM, "widthM", 0.1, 100),
        heightM: num(p.heightM, "heightM", 0.1, 100),
        lockWidth: true,
        lockHeight: true,
      };
    } else if (p.diagonalIn !== undefined || p.aspect !== undefined) {
      const aspect = p.aspect ?? base.aspect;
      const diagonalIn = p.diagonalIn !== undefined
        ? num(p.diagonalIn, "diagonalIn", 10, 2000)
        : pictureSize(base.widthM, base.heightM, base.aspect).diagonalIn;
      // A diagonal describes a picture, not a wall: any pinned sides are released.
      sized = { ...resizeSurface({ aspect, widthM: 0, heightM: 0 }, { diagonalIn }), lockWidth: undefined, lockHeight: undefined };
    }

    const patch: Partial<Omit<FloorplanProjection, "id">> = { ...sized };
    if (p.lowerEdgeM !== undefined) patch.screenBottomM = p.lowerEdgeM === null ? undefined : num(p.lowerEdgeM, "lowerEdgeM", 0, 50);
    if (p.model !== undefined) patch.model = p.model === null ? undefined : requireText(p.model, "model");

    const viewing = { ...(existing?.viewing ?? DEFAULT_VIEWING) };
    let viewingChanged = false;
    if (p.task !== undefined) {
      if (!(VIEWING_TASKS_WIRE as readonly string[]).includes(p.task)) throw new CommandError(`task must be one of ${VIEWING_TASKS_WIRE.join(", ")}.`);
      viewing.task = p.task; viewingChanged = true;
    }
    if (p.pixelsV !== undefined) { viewing.pixelsV = p.pixelsV === null ? undefined : num(p.pixelsV, "pixelsV", 100, 20000); viewingChanged = true; }
    if (p.elementPct !== undefined) { viewing.elementPct = num(p.elementPct, "elementPct", 0.1, 20); viewingChanged = true; }
    if (p.eyeHeightM !== undefined) { viewing.eyeHeightM = num(p.eyeHeightM, "eyeHeightM", 0.3, 3); viewingChanged = true; }
    if (p.heatmap !== undefined) { viewing.heatmap = p.heatmap ? undefined : false; viewingChanged = true; }
    if (viewingChanged) patch.viewing = viewing;

    if (p.audience === null) patch.audience = undefined;
    else if (p.audience !== undefined) {
      const a = p.audience;
      if (typeof a !== "object") throw new CommandError("audience must be { nearM, depthM, widthM, offsetM? } or null.");
      const spec = {
        nearM: num(a.nearM, "audience.nearM", 0, 500),
        depthM: num(a.depthM, "audience.depthM", AUDIENCE_MIN_SIDE_M, 500),
        widthM: num(a.widthM, "audience.widthM", AUDIENCE_MIN_SIDE_M, 500),
        offsetM: a.offsetM !== undefined ? num(a.offsetM, "audience.offsetM", -500, 500) : 0,
      };
      // In front of the display as it hangs now.
      patch.audience = audienceInFront(resolveProjection({ ...base, kind: "display" } as FloorplanProjection, symbol), spec, page.scaleDenominator);
    }

    if (existing) {
      if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass at least one property of the display.");
      st().updateFloorplanProjection(page.id, existing.id, patch);
    } else {
      st().addFloorplanProjection(page.id, { ...defaultDisplayFor(symbol), ...patch });
    }

    const live = requireFloorplan(page.id);
    const liveSymbol = requireSymbol(live, symbol.id);
    const saved = resolveProjection(live.projections!.find((pr) => pr.symbolId === symbol.id && pr.kind === "display")!, liveSymbol);
    const picture = pictureSize(saved.widthM, saved.heightM, saved.aspect);
    const view = viewingOnSheet(saved, picture, live.scaleDenominator).result;
    const r2 = (v: number | null) => (v === null ? null : Number(v.toFixed(2)));
    return {
      ...displaySummary(saved),
      /** Viewing distances after AVIXA DISCAS, metres from the display. `issues` lists what
       *  of the audience area lies outside the recommendation. */
      viewing: {
        task: (saved.viewing ?? DEFAULT_VIEWING).task,
        farthestM: r2(view.limits.farthestM),
        closestM: r2(view.limits.closestM),
        audience: view.zone ? { nearestM: r2(view.zone.nearestM), farthestM: r2(view.zone.farthestM), maxAngleDeg: Math.round(view.zone.maxAngleDeg) } : null,
        issues: view.issues.map((i) => ({ kind: i.kind, ...(i.byM !== undefined ? { byM: r2(i.byM) } : {}), ...(i.deg !== undefined ? { deg: Math.round(i.deg) } : {}) })),
        ...(view.requiredHeightM !== undefined ? { requiredHeightM: Number((Math.ceil(view.requiredHeightM * 100) / 100).toFixed(2)) } : {}),
      },
    };
  },

  remove_floorplan_display: (params) => {
    const { pageId, symbolId } = (params ?? {}) as unknown as RemoveFloorplanDisplayParams;
    const page = requireFloorplan(pageId);
    const symbol = requireSymbol(page, symbolId);
    const display = (page.projections ?? []).find((pr) => pr.symbolId === symbol.id && pr.kind === "display");
    if (!display) throw new CommandError(`Symbol "${symbol.id}" has no display size.`);
    st().removeFloorplanProjection(page.id, display.id);
    return { removed: symbol.id };
  },

  remove_floorplan_coverage: (params) => {
    const { pageId, coverageId } = (params ?? {}) as unknown as RemoveFloorplanCoverageParams;
    const page = requireFloorplan(pageId);
    const coverage = requireCoverage(page, coverageId);
    st().removeFloorplanCoverage(page.id, coverage.id);
    return { removed: coverage.id };
  },

  // ── Floorplans (Ship 10) ─────────────────────────────────────────

  list_floorplans: () => {
    const pages = floorplanPages().map(floorplanSummary);
    return { pageCount: pages.length, pages };
  },

  create_floorplan: (params) => {
    const { label, paperId, orientation, scaleDenominator, kind } = (params ?? {}) as unknown as CreateFloorplanParams;
    const planKind = kind !== undefined ? validateKind(kind) : "generic";
    const paper = paperId !== undefined ? validatePaper(paperId) : "iso-a1";
    const orient = orientation !== undefined ? validateOrientation(orientation) : "landscape";
    let scale = 50;
    if (scaleDenominator !== undefined) {
      const r = validateScaleDenominator(scaleDenominator);
      if (!r.ok) throw new CommandError(r.error);
      scale = r.scaleDenominator;
    }
    const pageLabel = typeof label === "string" && label.trim() ? label.trim() : undefined;
    // addFloorplanPage pushes one undo entry; the follow-up paper/scale sets each push
    // their own, which is acceptable for a create — the page is new either way.
    const pageId = st().addFloorplanPage(pageLabel, planKind);
    if (paper !== "iso-a1" || orient !== "landscape") st().setFloorplanPaper(pageId, paper, orient);
    if (scale !== 50) st().setFloorplanScale(pageId, scale);
    return floorplanSummary(requireFloorplan(pageId));
  },

  update_floorplan: (params) => {
    const { pageId, label, paperId, orientation, scaleDenominator, kind, labelTemplate } = (params ?? {}) as unknown as UpdateFloorplanParams;
    const page = requireFloorplan(pageId);
    if (label !== undefined) st().renameFloorplanPage(page.id, requireText(label, "label"));
    if (kind !== undefined) st().applyFloorplanPreset(page.id, validateKind(kind));
    if (labelTemplate !== undefined) st().updateFloorplanPage(page.id, { labelTemplate: String(labelTemplate).trim() || undefined });
    if (paperId !== undefined || orientation !== undefined) {
      const live = requireFloorplan(page.id);
      st().setFloorplanPaper(
        page.id,
        paperId !== undefined ? validatePaper(paperId) : live.paperId,
        orientation !== undefined ? validateOrientation(orientation) : live.orientation,
        live.customWidthIn,
        live.customHeightIn,
      );
    }
    if (scaleDenominator !== undefined) {
      const r = validateScaleDenominator(scaleDenominator);
      if (!r.ok) throw new CommandError(r.error);
      st().setFloorplanScale(page.id, r.scaleDenominator);
    }
    return floorplanSummary(requireFloorplan(page.id));
  },

  add_floorplan_group: (params) => {
    const p = (params ?? {}) as unknown as AddFloorplanGroupParams;
    const page = requireFloorplan(p.pageId);
    const patch = groupPatchFromSpec({ ...p, label: requireText(p.label, "label") });
    // A group bound to a library model inherits its legend line and install note, so the
    // fixed cable spec written on the template reads the same on every plan.
    const template = p.templateId ? getTemplateById(String(p.templateId), st().customTemplates) : undefined;
    if (template) {
      if (patch.description === undefined) patch.description = legendDescriptionFor(template);
      // The mounting note stands at the group's own legend row.
      if (p.installNote === undefined && template.installNotes?.trim()) patch.installNote = template.installNotes.trim();
      if (patch.imageCaption === undefined && template.modelNumber) patch.imageCaption = template.modelNumber;
      // Numbering follows the model, as when a device is dropped in the editor: speakers per
      // amplifier line, access points AP1, AP2 … — unless the caller said otherwise.
      if (p.numbering === undefined && p.labelPrefix === undefined) {
        Object.assign(patch, numberingForDevice({ deviceType: template.deviceType, hasSpeakerLoad: Boolean(template.speakerLoad), hasWifi: Boolean(template.wifi) }));
      }
      // The model's standing symbol, unless the caller chose shape/color/glyph explicitly.
      const symbol = planSymbolFor({ ...template, templateId: template.id });
      if (patch.shape === undefined) patch.shape = symbol.shape;
      if (patch.color === undefined) patch.color = symbol.color;
      if (patch.glyph === undefined && symbol.glyph) patch.glyph = symbol.glyph;
      if (patch.symbolImageSrc === undefined && symbol.imageSrc) patch.symbolImageSrc = symbol.imageSrc;
      // An explicit symbolLibraryId — "" included, which means "none" — beats the model's.
      if (!("symbolLibraryId" in patch) && symbol.libraryId) patch.symbolLibraryId = symbol.libraryId;
      if (patch.outlineColor === undefined && symbol.outlineColor) patch.outlineColor = symbol.outlineColor;
      if (patch.outlineWidthMm === undefined && symbol.outlineWidthMm !== undefined) patch.outlineWidthMm = symbol.outlineWidthMm;
      // Asked by the caller, not by the patch: "off" and "depth" are stored as nothing there.
      if (p.trueSize === undefined && symbol.trueSize) patch.trueSize = true;
      if (p.footprint === undefined && symbol.footprint) patch.footprint = symbol.footprint;
      if (symbol.view) patch.symbolView = symbol.view;
    }
    if (template) pruefeNormzeichen(patch);
    const groupId = st().addFloorplanGroup(page.id, patch);
    const group = requireGroup(requireFloorplan(page.id), groupId);
    return { groupId, label: group.label, color: group.color, shape: group.shape, description: group.description, installNote: group.installNote ?? null, labelPrefix: group.labelPrefix, imageUrl: group.imageUrl, ...planSymbolSummary(group.symbolLibraryId) };
  },

  update_floorplan_group: (params) => {
    const p = (params ?? {}) as unknown as UpdateFloorplanGroupParams;
    const page = requireFloorplan(p.pageId);
    const group = requireGroup(page, p.groupId);
    const { pageId: _p, groupId: _g, turnPlacedSymbols, ...spec } = p;
    const patch = groupPatchFromSpec(spec, group);
    if (Object.keys(patch).length === 0 && !turnPlacedSymbols) throw new CommandError("Nothing to update — pass at least one group property.");
    if (Object.keys(patch).length > 0) st().updateFloorplanGroup(page.id, group.id, patch);
    // The group's direction is where new symbols face; asked to, the placed ones turn too.
    if (turnPlacedSymbols) {
      const facing = normalizeFacing(requireGroup(requireFloorplan(page.id), group.id).rotationDeg ?? 0);
      for (const sym of requireFloorplan(page.id).symbols.filter((s) => s.groupId === group.id)) {
        st().updateFloorplanSymbol(page.id, sym.id, { rotationDeg: facing });
      }
    }
    const updated = requireGroup(requireFloorplan(page.id), group.id);
    return { groupId: updated.id, label: updated.label, color: updated.color, shape: updated.shape, description: updated.description, installNote: updated.installNote ?? null, labelPrefix: updated.labelPrefix, ...planSymbolSummary(updated.symbolLibraryId), symbolFill: updated.symbolFill ?? null };
  },

  search_plan_symbols: async (params) => {
    const p = (params ?? {}) as unknown as SearchPlanSymbolsParams;
    const query = typeof p.query === "string" ? p.query.trim() : "";
    if (!query) throw new CommandError("query is required — a name or chapter, e.g. \"Schutzkontakt\", \"Kamera\", \"11-14\".");
    if (p.library !== undefined && p.library !== "bhe" && p.library !== "qet") throw new CommandError('library must be "bhe" or "qet".');
    const limit = p.limit === undefined ? 20 : Math.trunc(Number(p.limit));
    if (!Number.isFinite(limit) || limit < 1 || limit > 80) throw new CommandError("limit must be a whole number from 1 to 80.");
    // Startup loads the catalogues; asking again costs nothing and covers a fresh tab.
    const categories = await loadSymbolLibrary();
    const pool = p.library ? categories.filter((c) => categoryLibrary(c) === p.library) : categories;
    const results = searchSymbolLibrary(query, pool, limit).map((hit) => ({
      id: hit.id,
      name: hit.name,
      chapter: `${hit.category.no} ${hit.category.label}`.trim(),
      library: categoryLibrary(hit.category),
    }));
    return {
      results,
      libraries: Object.fromEntries(
        SYMBOL_LIBRARIES.map((lib) => [lib.key, { label: lib.label, installed: symbolLibraryInstalled(categories, lib.key) }]),
      ),
    };
  },

  place_floorplan_symbols: (params) => {
    const { pageId, symbols } = (params ?? {}) as unknown as PlaceFloorplanSymbolsParams;
    const page = requireFloorplan(pageId);
    const place = (source: DeviceSource) => {
      const outcome = runBatch<FloorplanSymbolSpec, ReturnType<typeof placeSymbolCore>>(symbols, MAX_BATCH_ITEMS, (spec) => placeSymbolCore(page, spec, source));
      if (!outcome.ok) throw new CommandError(outcome.error);
      return { pageId: page.id, results: outcome.results, succeeded: outcome.succeeded, failed: outcome.failed };
    };
    // The templates are fetched only when a symbol brings its device along — and only a
    // symbol whose group or own spec names a template can, so the rest refuse without it.
    const needsTemplates = Array.isArray(symbols) && symbols.some((s) => s && (s.deviceId === undefined || s.deviceId === null)
      && (s.templateId || page.groups.find((g) => g.id === s.groupId)?.templateId));
    if (!needsTemplates) return place(null);
    return allTemplates().then((templates) => place({ templates, nextSpot: schematicSpots() }));
  },

  update_floorplan_symbol: (params) => {
    const p = (params ?? {}) as unknown as UpdateFloorplanSymbolParams;
    const page = requireFloorplan(p.pageId);
    const symbol = requireSymbol(page, p.symbolId);
    const patch: Partial<Omit<FloorplanSymbol, "id">> = {};
    if (p.groupId !== undefined) patch.groupId = requireGroup(page, p.groupId).id;
    // A symbol Claude touches keeps standing for a device: relinking is fine, unlinking is not.
    if (p.deviceId === null) throw new CommandError("A symbol cannot be unlinked from its device — link another deviceId, or remove the symbol (remove_floorplan_symbol).");
    if (p.deviceId !== undefined) patch.deviceNodeId = requireDevice(p.deviceId).id;
    if (p.xM !== undefined || p.yM !== undefined) {
      const current = paperToRealM(page, symbol.positionMm);
      const pos = validateRealPosition(p.xM ?? current.xM, p.yM ?? current.yM);
      if (!pos.ok) throw new CommandError(pos.error);
      patch.positionMm = realMToPaper(page, pos.xM, pos.yM);
    }
    if (p.lineNo !== undefined) patch.lineNo = p.lineNo === null ? undefined : String(p.lineNo).trim() || undefined;
    if (p.seq !== undefined) {
      if (!Number.isInteger(p.seq) || p.seq < 1) throw new CommandError("seq must be a whole number ≥ 1.");
      patch.seq = p.seq;
    }
    if (p.label !== undefined) patch.label = requireText(p.label, "label");
    else if (p.lineNo !== undefined || p.seq !== undefined) {
      // Structured fields changed and no explicit label: rebuild it from the template.
      const line = p.lineNo !== undefined ? patch.lineNo : symbol.lineNo;
      const seq = patch.seq ?? symbol.seq;
      const group = page.groups.find((g) => g.id === (patch.groupId ?? symbol.groupId));
      patch.label = formatSymbolLabel(effectiveLabelTemplate(page), { line, n: seq, group: group?.label });
    }
    if (p.labelPosition !== undefined) Object.assign(patch, labelPlacementFor(validateLabelPosition(p.labelPosition), page.symbolSizeMm, page.labelSizeMm));
    if (p.labelRotationDeg !== undefined) patch.labelRotationDeg = validateRotation(p.labelRotationDeg);
    if (p.rotationDeg !== undefined) patch.rotationDeg = validateFacing(p.rotationDeg);
    if (p.notes !== undefined) patch.notes = String(p.notes) || undefined;
    const ziel = requireGroup(page, patch.groupId ?? symbol.groupId);
    if (p.symbolLibraryId !== undefined) patch.symbolLibraryId = eigenesZeichenAusSpec(ziel, p.symbolLibraryId);
    // Moved into a group that draws its model's symbol: its own one goes.
    else if (patch.groupId && symbol.symbolLibraryId && istGeraetesymbol(ziel)) patch.symbolLibraryId = undefined;
    if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass at least one symbol property.");
    st().updateFloorplanSymbol(page.id, symbol.id, patch);
    const updated = requireSymbol(requireFloorplan(page.id), symbol.id);
    return { symbolId: updated.id, groupId: updated.groupId, label: updated.label, lineNo: updated.lineNo, seq: updated.seq, deviceId: updated.deviceNodeId, rotationDeg: updated.rotationDeg ?? 0, ...eigenesZeichenSummary(updated), ...paperToRealM(page, updated.positionMm) };
  },

  remove_floorplan_symbol: (params) => {
    const { pageId, symbolId } = (params ?? {}) as unknown as RemoveFloorplanSymbolParams;
    const page = requireFloorplan(pageId);
    const symbol = requireSymbol(page, symbolId);
    st().removeFloorplanSymbol(page.id, symbol.id);
    return { removed: true, symbolId: symbol.id };
  },

  set_floorplan_legend: (params) => {
    const { pageId, visible, title, notesTitle, notes, showImages, onlyUsedGroups, showLines, linesTitle, showStructures } = (params ?? {}) as unknown as SetFloorplanLegendParams;
    const page = requireFloorplan(pageId);
    const patch: Partial<FloorplanPage["legend"]> = {};
    if (visible !== undefined) patch.visible = Boolean(visible);
    if (title !== undefined) patch.title = String(title);
    if (notesTitle !== undefined) patch.notesTitle = String(notesTitle);
    if (notes !== undefined) {
      if (!Array.isArray(notes) || notes.some((n) => typeof n !== "string")) throw new CommandError("notes must be an array of strings (one per line).");
      patch.notes = notes;
    }
    if (showImages !== undefined) patch.showImages = Boolean(showImages);
    if (onlyUsedGroups !== undefined) patch.onlyUsedGroups = Boolean(onlyUsedGroups);
    if (showLines !== undefined) patch.showLines = Boolean(showLines);
    if (showStructures !== undefined) patch.showStructures = Boolean(showStructures);
    if (linesTitle !== undefined) patch.linesTitle = String(linesTitle) || undefined;
    if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass at least one legend property.");
    st().updateFloorplanLegend(page.id, patch);
    return floorplanSummary(requireFloorplan(page.id)).legend;
  },

  set_floorplan_drawing_block: (params) => {
    const p = (params ?? {}) as unknown as SetFloorplanDrawingBlockParams;
    const page = requireFloorplan(p.pageId);
    const patch: Partial<FloorplanDrawingBlock> = {};
    if (p.visible !== undefined) patch.visible = Boolean(p.visible);
    if (p.title !== undefined) patch.title = String(p.title);
    if (p.subtitle !== undefined) patch.subtitle = String(p.subtitle);
    if (p.disclaimer !== undefined) patch.disclaimer = String(p.disclaimer);
    if (p.showLogo !== undefined) patch.showLogo = Boolean(p.showLogo);
    if (p.showNorthArrow !== undefined) patch.showNorthArrow = Boolean(p.showNorthArrow);
    if (p.northRotationDeg !== undefined) {
      if (typeof p.northRotationDeg !== "number" || !Number.isFinite(p.northRotationDeg)) throw new CommandError("northRotationDeg must be a number of degrees.");
      patch.northRotationDeg = p.northRotationDeg;
    }
    if (p.fields !== undefined) {
      if (!Array.isArray(p.fields)) throw new CommandError("fields must be an array of { label, value, wide? }.");
      patch.fields = p.fields.map((f, i): FloorplanDrawingField => ({
        id: nextDrawingFieldId(),
        label: requireText(f?.label, `fields[${i}].label`),
        value: typeof f?.value === "string" ? f.value : "",
        wide: f?.wide ? true : undefined,
      }));
    }
    if (p.revisions !== undefined) {
      if (!Array.isArray(p.revisions)) throw new CommandError("revisions must be an array of { description, index?, date?, author?, checkedBy? }.");
      const rows: FloorplanRevision[] = [];
      for (const r of p.revisions) rows.push(revisionFromSpec(rows, r ?? {}));
      patch.revisions = rows;
    }
    if (p.revisionHeaders !== undefined) {
      if (!Array.isArray(p.revisionHeaders) || p.revisionHeaders.length !== 5 || p.revisionHeaders.some((h) => typeof h !== "string")) {
        throw new CommandError("revisionHeaders must be five strings: index, date, description, author, checked.");
      }
      patch.revisionHeaders = [...p.revisionHeaders] as FloorplanDrawingBlock["revisionHeaders"];
    }
    if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass at least one drawing block property.");
    st().updateFloorplanDrawingBlock(page.id, patch);
    return floorplanSummary(requireFloorplan(page.id)).drawingBlock;
  },

  add_floorplan_revision: (params) => {
    const p = (params ?? {}) as unknown as AddFloorplanRevisionParams;
    const page = requireFloorplan(p.pageId);
    const revision = revisionFromSpec(page.drawingBlock.revisions, p);
    st().updateFloorplanDrawingBlock(page.id, { revisions: [...page.drawingBlock.revisions, revision] });
    return { revision, revisionCount: page.drawingBlock.revisions.length + 1 };
  },

  add_floorplan_structures: (params) => {
    const { pageId, structures } = (params ?? {}) as unknown as AddFloorplanStructuresParams;
    const page = requireFloorplan(pageId);
    const outcome = runBatch<FloorplanStructureSpec, ReturnType<typeof structureSummary>>(structures, MAX_BATCH_ITEMS, (spec) => {
      if (spec?.kind === undefined) throw new CommandError("kind is required: beam or truss.");
      if (spec.points === undefined) throw new CommandError("points is required: the run's centre line, at least two { xM, yM }.");
      const live = requireFloorplan(page.id);
      const patch = structurePatchFromSpec(live, spec);
      const full = { ...patch, kind: patch.kind!, pointsMm: patch.pointsMm! } as Omit<FloorplanStructure, "id">;
      if (full.kind === "truss" && !full.trussType) full.trussType = DEFAULT_TRUSS_TYPE;
      if (full.kind === "beam") delete full.trussType;
      const [id] = st().addFloorplanStructures(live.id, [full]);
      const made = requireFloorplan(page.id).structures!.find((s) => s.id === id)!;
      return structureSummary(requireFloorplan(page.id), made);
    });
    if (!outcome.ok) throw new CommandError(outcome.error);
    return { pageId: page.id, results: outcome.results, succeeded: outcome.succeeded, failed: outcome.failed };
  },

  update_floorplan_structure: (params) => {
    const p = (params ?? {}) as unknown as UpdateFloorplanStructureParams;
    const page = requireFloorplan(p.pageId);
    const current = (page.structures ?? []).find((s) => s.id === p.structureId);
    if (!current) throw new CommandError(`No structure "${p.structureId}" on floorplan "${page.id}". Call list_floorplans first.`);
    const patch = structurePatchFromSpec(page, p);
    if (p.hidden !== undefined) patch.hidden = p.hidden ? true : undefined;
    if (patch.kind === "beam") patch.trussType = undefined;
    if (patch.kind === "truss" && !current.trussType && !patch.trussType) patch.trussType = DEFAULT_TRUSS_TYPE;
    if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass at least one structure property.");
    st().updateFloorplanStructure(page.id, current.id, patch);
    const live = requireFloorplan(page.id);
    return structureSummary(live, live.structures!.find((s) => s.id === current.id)!);
  },

  remove_floorplan_structure: (params) => {
    const p = (params ?? {}) as unknown as RemoveFloorplanStructureParams;
    const page = requireFloorplan(p.pageId);
    if (!(page.structures ?? []).some((s) => s.id === p.structureId)) throw new CommandError(`No structure "${p.structureId}" on floorplan "${page.id}".`);
    st().removeFloorplanStructure(page.id, p.structureId);
    return { removed: true, structureId: p.structureId };
  },

  add_floorplan_cables: (params) => {
    const { pageId, cables } = (params ?? {}) as unknown as AddFloorplanCablesParams;
    const page = requireFloorplan(pageId);
    const outcome = runBatch<FloorplanCableSpec, { cableId: string; kind: string; lengthM: number }>(cables, MAX_BATCH_ITEMS, (spec) => {
      const live = requireFloorplan(page.id);
      const kind = spec.kind ?? "cable";
      if (kind === "duct" || kind === "tray") {
        const patch = trassePatchFromSpec(live, { ...spec, kind });
        if (!patch.punkteMm) throw new CommandError("A duct or tray needs points.");
        const id = st().addFloorplanTrasse(live.id, { art: patch.art!, punkteMm: patch.punkteMm, ...patch });
        const made = requireFloorplan(page.id);
        return { cableId: id, kind, lengthM: trasseLaengeM(made.trassen!.find((x) => x.id === id)!, made) };
      }
      if (kind !== "cable") throw new CommandError("kind must be cable, duct or tray.");
      const patch = cablePatchFromSpec(live, spec);
      if (!patch.punkteMm) throw new CommandError("A cable needs points, or fromSymbolId and toSymbolId for a straight line between two symbols.");
      const id = st().addFloorplanCable(live.id, { verlegung: "decke", ...patch, punkteMm: patch.punkteMm });
      const made = requireFloorplan(page.id);
      return { cableId: id, kind, lengthM: kabelLaenge(made.cables!.find((c) => c.id === id)!, made, kabelKontextJetzt()).gesamtM };
    });
    if (!outcome.ok) throw new CommandError(outcome.error);
    return { pageId: page.id, results: outcome.results, succeeded: outcome.succeeded, failed: outcome.failed };
  },

  update_floorplan_cable: (params) => {
    const p = (params ?? {}) as unknown as UpdateFloorplanCableParams;
    const page = requireFloorplan(p.pageId);
    const trasse = (page.trassen ?? []).find((x) => x.id === p.cableId);
    if (trasse) {
      const patch = trassePatchFromSpec(page, p);
      if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass at least one property.");
      st().updateFloorplanTrasse(page.id, trasse.id, patch);
      return cableSummaries(requireFloorplan(page.id)).ducts.find((x) => x.cableId === trasse.id);
    }
    const current = (page.cables ?? []).find((c) => c.id === p.cableId);
    if (!current) throw new CommandError(`No cable, duct or tray "${p.cableId}" on floorplan "${page.id}". Call list_floorplans first.`);
    const patch = cablePatchFromSpec(page, p, current);
    if (p.clearReference) patch.bezug = undefined;
    if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass at least one property.");
    st().updateFloorplanCable(page.id, current.id, patch);
    return cableSummaries(requireFloorplan(page.id)).cables.find((x) => x.cableId === current.id);
  },

  remove_floorplan_cable: (params) => {
    const p = (params ?? {}) as unknown as RemoveFloorplanCableParams;
    const page = requireFloorplan(p.pageId);
    if ((page.trassen ?? []).some((x) => x.id === p.cableId)) st().removeFloorplanTrasse(page.id, p.cableId);
    else if ((page.cables ?? []).some((c) => c.id === p.cableId)) st().removeFloorplanCable(page.id, p.cableId);
    else throw new CommandError(`No cable, duct or tray "${p.cableId}" on floorplan "${page.id}".`);
    return { removed: true, cableId: p.cableId };
  },

  set_floorplan_storey: (params) => {
    const p = (params ?? {}) as unknown as SetFloorplanStoreyParams;
    const page = requireFloorplan(p.pageId);
    const patch: { geschoss?: number; deckenhoeheM?: number } = {};
    let any = false;
    if (p.storey !== undefined) {
      if (p.storey !== null && (!Number.isInteger(p.storey) || p.storey < -5 || p.storey > 50)) throw new CommandError("storey must be a whole number: 0 = ground floor, 1 = first floor, -1 = basement.");
      patch.geschoss = p.storey ?? undefined;
      any = true;
    }
    if (p.roomHeightM !== undefined) {
      if (p.roomHeightM !== null && (typeof p.roomHeightM !== "number" || !(p.roomHeightM > 0) || p.roomHeightM > 30)) throw new CommandError("roomHeightM must be the clear room height in metres, above 0.");
      patch.deckenhoeheM = p.roomHeightM ?? undefined;
      any = true;
    }
    if (any) st().updateFloorplanPage(page.id, patch);
    if (p.slabM !== undefined) {
      const slab = nonNegative(p.slabM, "slabM");
      if (slab > 3) throw new CommandError("slabM is the thickness of a floor slab in metres, e.g. 0.3.");
      st().setKabelEinstellungen({ deckeM: slab });
      any = true;
    }
    if (!any) throw new CommandError("Nothing to set — pass storey, roomHeightM or slabM.");
    const live = requireFloorplan(page.id);
    return { pageId: live.id, storey: live.geschoss ?? null, roomHeightM: live.deckenhoeheM ?? null, slabM: kabelKontextJetzt().einstellungen?.deckeM ?? 0.3 };
  },

  set_floorplan_riser: (params) => {
    const p = (params ?? {}) as unknown as SetFloorplanRiserParams;
    const page = requireFloorplan(p.pageId);
    const storeyOf = (v: unknown, name: string) => {
      if (!Number.isInteger(v)) throw new CommandError(`${name} must be a whole number: 0 = ground floor, 1 = first floor, -1 = basement.`);
      return v as number;
    };
    const ort = () => {
      const pos = validateRealPosition(p.xM, p.yM);
      if (!pos.ok) throw new CommandError(pos.error);
      return realMToPaper(page, pos.xM, pos.yM);
    };
    let id = p.riserId;
    if (id === undefined) {
      if (page.geschoss === undefined && geschossAusName(page.label) === undefined) {
        throw new CommandError(`Floorplan "${page.id}" has no storey yet and its name does not tell it. Call set_floorplan_storey first.`);
      }
      const eigen = page.geschoss ?? geschossAusName(page.label)!;
      const bereich = p.fromStorey !== undefined || p.toStorey !== undefined
        ? { von: p.fromStorey !== undefined ? storeyOf(p.fromStorey, "fromStorey") : eigen - 1, bis: p.toStorey !== undefined ? storeyOf(p.toStorey, "toStorey") : eigen + 1 }
        : undefined;
      if (bereich && (bereich.von > eigen || bereich.bis < eigen)) throw new CommandError(`fromStorey … toStorey must include this plan's storey (${eigen}).`);
      id = st().addSteigepunkt(page.id, ort(), bereich);
      if (!id) throw new CommandError("The riser point could not be set.");
      if (p.name?.trim()) st().updateSteigepunkt(page.id, id, { name: p.name.trim() });
    } else {
      if (!(page.steigepunkte ?? []).some((s) => s.id === id)) throw new CommandError(`No riser point "${id}" on floorplan "${page.id}". list_floorplans reports them under riserPoints.`);
      const patch: { positionMm?: { x: number; y: number }; name?: string } = {};
      if (p.xM !== undefined || p.yM !== undefined) patch.positionMm = ort();
      if (p.name !== undefined) {
        if (!p.name.trim()) throw new CommandError("name must not be empty.");
        patch.name = p.name.trim();
      }
      const reach = p.fromStorey !== undefined || p.toStorey !== undefined;
      if (!reach && Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass xM and yM, name, fromStorey or toStorey.");
      if (Object.keys(patch).length) st().updateSteigepunkt(page.id, id, patch);
      if (reach) {
        const ganz = alleSteigepunkte(st().pages).find((s) => s.id === id);
        const jetzt = (ganz && steigepunktBereich(ganz)) ?? { von: page.geschoss ?? 0, bis: page.geschoss ?? 0 };
        const bereich = { von: p.fromStorey !== undefined ? storeyOf(p.fromStorey, "fromStorey") : jetzt.von, bis: p.toStorey !== undefined ? storeyOf(p.toStorey, "toStorey") : jetzt.bis };
        if (page.geschoss === undefined || bereich.von > page.geschoss || bereich.bis < page.geschoss) throw new CommandError("fromStorey … toStorey must include this plan's storey.");
        st().setSteigepunktBereich(page.id, id, bereich);
      }
    }
    return { pageId: page.id, ...riserSummaries(requireFloorplan(page.id)).find((s) => s.riserId === id)! };
  },

  remove_floorplan_riser: (params) => {
    const p = (params ?? {}) as unknown as RemoveFloorplanRiserParams;
    if (typeof p.riserId !== "string" || !p.riserId) throw new CommandError("riserId is required. list_floorplans reports riser points under riserPoints.");
    const plaene = floorplanPages().filter((pg) => (pg.steigepunkte ?? []).some((s) => s.id === p.riserId));
    if (p.pageId !== undefined) requireFloorplan(p.pageId);
    const betroffen = p.pageId !== undefined ? plaene.filter((pg) => pg.id === p.pageId) : plaene;
    if (betroffen.length === 0) throw new CommandError(`No riser point "${p.riserId}"${p.pageId ? ` on floorplan "${p.pageId}"` : ""}.`);
    st().removeSteigepunkt(p.riserId, p.pageId);
    return { removed: true, riserId: p.riserId, pageIds: betroffen.map((pg) => pg.id) };
  },

  detect_floorplan_rooms: async (params) => {
    const p = (params ?? {}) as { pageId?: unknown; wallLayer?: unknown };
    const page = requireFloorplan(p.pageId);
    const r = await raeumeErkennenImPlan(page.id, typeof p.wallLayer === "string" && p.wallLayer.trim() ? p.wallLayer : undefined);
    if (!r.ok) {
      throw new CommandError(
        r.grund === "kein-pdf" ? "Rooms can only be detected on a plan imported as a vector PDF or a DXF. Draw them with set_floorplan_room instead."
        : r.grund === "keine-quelle" ? "The plan's source PDF is not on this computer any more — the user has to re-import the plan. Or draw the rooms with set_floorplan_room."
        : r.grund === "nichts" ? "No room labels and no closed areas found in this plan. Draw the rooms with set_floorplan_room."
        : "Could not read the geometry of this PDF.",
      );
    }
    return {
      pageId: page.id, detected: r.raeume, toCheck: r.pruefen, offered: r.vorschlaege, wallsTaken: r.waende,
      // Without a wall layer there are labels but no outlines: the layers are named to choose from.
      ...(r.wandEbene ? { wallLayer: r.ebenen.find((l) => l.id === r.wandEbene)?.name ?? r.wandEbene } : { wallLayer: null, layers: r.ebenen.slice(0, 30).map((l) => ({ name: l.name, strokes: l.count })) }),
      rooms: roomSummaries(requireFloorplan(page.id)),
    };
  },

  set_floorplan_room: (params) => {
    const p = (params ?? {}) as unknown as SetFloorplanRoomParams;
    const page = requireFloorplan(p.pageId);
    const patch: Partial<Omit<FloorplanRoom, "id">> = {};
    if (p.outline !== undefined) {
      if (!Array.isArray(p.outline) || p.outline.length < 3) throw new CommandError("outline needs at least three { xM, yM } — the corners of the room.");
      patch.umrissMm = p.outline.map((pt) => {
        const pos = validateRealPosition(pt?.xM, pt?.yM);
        if (!pos.ok) throw new CommandError(pos.error);
        return realMToPaper(page, pos.xM, pos.yM);
      });
      patch.ortMm = patch.umrissMm.reduce((a, q) => ({ x: a.x + q.x / patch.umrissMm!.length, y: a.y + q.y / patch.umrissMm!.length }), { x: 0, y: 0 });
      patch.pruefen = undefined;
    }
    if (p.name !== undefined) patch.name = p.name.trim();
    if (p.number !== undefined) patch.nummer = p.number.trim() || undefined;
    if (p.heightM !== undefined) {
      if (p.heightM !== null && (typeof p.heightM !== "number" || !(p.heightM > 0) || p.heightM > 30)) throw new CommandError("heightM must be the clear room height in metres, above 0, or null.");
      patch.hoeheM = p.heightM ?? undefined;
    }
    if (p.checked) patch.pruefen = undefined;
    let id = p.roomId;
    if (id === undefined) {
      if (!patch.umrissMm) throw new CommandError("A new room needs outline. To read the rooms off the plan call detect_floorplan_rooms.");
      if (!patch.name) throw new CommandError("A new room needs a name.");
      id = st().addFloorplanRoom(page.id, { name: patch.name, ortMm: patch.ortMm!, ...patch, quelle: "mcp" });
    } else {
      const room = (page.rooms ?? []).find((r) => r.id === id);
      if (!room) throw new CommandError(`No room "${id}" on floorplan "${page.id}". list_floorplans reports them under rooms.`);
      if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass name, number, heightM, outline or checked.");
      if (patch.name === "" && !room.vorschlag) throw new CommandError("name must not be empty.");
      // A change settles the room: detecting again leaves it alone, and a named offer is a room.
      st().updateFloorplanRoom(page.id, id, { ...patch, geaendert: true, ...(patch.name ? { vorschlag: undefined } : {}) });
    }
    return { pageId: page.id, ...roomSummaries(requireFloorplan(page.id)).find((r) => r.roomId === id)! };
  },

  remove_floorplan_room: (params) => {
    const p = (params ?? {}) as unknown as RemoveFloorplanRoomParams;
    const page = requireFloorplan(p.pageId);
    if (!(page.rooms ?? []).some((r) => r.id === p.roomId)) throw new CommandError(`No room "${p.roomId}" on floorplan "${page.id}".`);
    st().removeFloorplanRoom(page.id, p.roomId);
    return { removed: true, roomId: p.roomId };
  },

  floorplan_rooms_to_schematic: (params) => {
    const page = requireFloorplan(((params ?? {}) as { pageId?: unknown }).pageId);
    if (!(page.rooms ?? []).some((r) => !r.vorschlag)) throw new CommandError(`Floorplan "${page.id}" has no rooms yet. Detect them with detect_floorplan_rooms or make them with set_floorplan_room.`);
    const r = st().raumKaestenAusPlan(page.id);
    return { pageId: page.id, boxesMade: r.kaesten, devicesFiled: r.geraete };
  },

  add_floorplan_notes: (params) => {
    const { pageId, notes } = (params ?? {}) as unknown as AddFloorplanNotesParams;
    const page = requireFloorplan(pageId);
    const outcome = runBatch<FloorplanNoteSpec, ReturnType<typeof addNoteCore>>(notes, MAX_BATCH_ITEMS, (spec) => addNoteCore(requireFloorplan(page.id), spec));
    if (!outcome.ok) throw new CommandError(outcome.error);
    return { pageId: page.id, results: outcome.results, succeeded: outcome.succeeded, failed: outcome.failed };
  },

  update_floorplan_note: (params) => {
    const p = (params ?? {}) as unknown as UpdateFloorplanNoteParams;
    const page = requireFloorplan(p.pageId);
    const note = page.notes.find((n) => n.id === p.noteId);
    if (!note) throw new CommandError(`No note "${p.noteId}" on floorplan "${page.id}". Call list_floorplans first.`);
    const patch: Partial<Omit<FloorplanPage["notes"][number], "id">> = {};
    if (p.text !== undefined) patch.text = requireText(p.text, "text");
    if (p.xM !== undefined || p.yM !== undefined) {
      const current = paperToRealM(page, note.positionMm);
      const pos = validateRealPosition(p.xM ?? current.xM, p.yM ?? current.yM);
      if (!pos.ok) throw new CommandError(pos.error);
      patch.positionMm = realMToPaper(page, pos.xM, pos.yM);
    }
    if (p.widthMm !== undefined) {
      if (typeof p.widthMm !== "number" || p.widthMm < 10) throw new CommandError("widthMm must be a number ≥ 10 (paper mm).");
      patch.widthMm = p.widthMm;
    }
    if (p.fontSizeMm !== undefined) {
      if (typeof p.fontSizeMm !== "number" || p.fontSizeMm <= 0) throw new CommandError("fontSizeMm must be a positive number (paper mm).");
      patch.fontSizeMm = p.fontSizeMm;
    }
    if (p.boxed !== undefined) patch.boxed = Boolean(p.boxed);
    if (p.color !== undefined) {
      const c = validateHexColor(p.color);
      if (!c.ok) throw new CommandError(c.error);
      patch.color = c.color;
    }
    if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass at least one note property.");
    st().updateFloorplanNote(page.id, note.id, patch);
    const updated = requireFloorplan(page.id).notes.find((n) => n.id === note.id)!;
    return { noteId: updated.id, text: updated.text, ...paperToRealM(page, updated.positionMm) };
  },

  delete_floorplan_note: (params) => {
    const { pageId, noteId } = (params ?? {}) as unknown as DeleteFloorplanNoteParams;
    const page = requireFloorplan(pageId);
    if (!page.notes.some((n) => n.id === noteId)) throw new CommandError(`No note "${noteId}" on floorplan "${page.id}".`);
    st().removeFloorplanNote(page.id, noteId);
    return { removed: true, noteId };
  },

  set_floorplan_masks: (params) => {
    const { pageId, masks } = (params ?? {}) as unknown as SetFloorplanMasksParams;
    const page = requireFloorplan(pageId);
    if (!Array.isArray(masks)) throw new CommandError("masks must be an array of { xMm, yMm, wMm, hMm } (paper mm); pass [] to clear.");
    if (masks.length > MAX_BATCH_ITEMS) throw new CommandError(`Too many masks (${masks.length}); the maximum is ${MAX_BATCH_ITEMS}.`);
    const sheet = sheetSizeMm(page);
    const rects = masks.map((m: FloorplanMaskSpec, i) => {
      const vals = [m?.xMm, m?.yMm, m?.wMm, m?.hMm];
      if (vals.some((v) => typeof v !== "number" || !Number.isFinite(v))) throw new CommandError(`masks[${i}]: xMm, yMm, wMm and hMm must be finite numbers (paper mm).`);
      if (m.wMm <= 0 || m.hMm <= 0) throw new CommandError(`masks[${i}]: wMm and hMm must be positive.`);
      if (m.xMm < 0 || m.yMm < 0 || m.xMm + m.wMm > sheet.w + 0.01 || m.yMm + m.hMm > sheet.h + 0.01) {
        throw new CommandError(`masks[${i}] is off the sheet — the sheet is ${Math.round(sheet.w)} × ${Math.round(sheet.h)} mm.`);
      }
      if (m.opacity !== undefined && (typeof m.opacity !== "number" || m.opacity <= 0 || m.opacity > 1)) {
        throw new CommandError(`masks[${i}]: opacity must be greater than 0 and at most 1.`);
      }
      return {
        positionMm: { x: m.xMm, y: m.yMm },
        sizeMm: { w: m.wMm, h: m.hMm },
        ...(m.rotationDeg ? { rotationDeg: Number(m.rotationDeg) } : {}),
        ...(m.opacity !== undefined && m.opacity < 1 ? { opacity: m.opacity } : {}),
        ...(m.locked ? { locked: true } : {}),
      };
    });
    for (const existing of page.masks) st().removeFloorplanMask(page.id, existing.id);
    const ids = rects.map((r) => st().addFloorplanMask(page.id, r));
    return { pageId: page.id, maskCount: ids.length, maskIds: ids };
  },

  // ── Amplifier lines & load (Ship 11) ────────────────────────────────

  list_floorplan_lines: (params) => {
    const { pageId } = (params ?? {}) as unknown as FloorplanPageRef;
    const page = requireFloorplan(pageId);
    const state = st();
    const report = computeLineLoads(page, state.nodes, state.edges, loadSpecLookup(state));
    return {
      pageId: page.id,
      lines: report.rows.map(lineRowSummary),
      amplifiers: amplifierSummaries(report.amps),
    };
  },

  // ── Loudspeaker simulation (SPEC-lautsprecher-pegel.md) ─────────────

  get_floorplan_simulation: async (params) => {
    const { pageId, points } = (params ?? {}) as unknown as FloorplanPageRef & { points?: unknown };
    const own = requireFloorplan(pageId);
    if (!own.simulationOf) {
      const sims = simulationPagesOf(own.id, st().pages).map((p) => `"${p.id}" (${p.label})`);
      throw new CommandError(
        sims.length
          ? `"${own.id}" is a floorplan, not a Simulationsplan. Its simulations: ${sims.join(", ")}.`
          : `"${own.id}" is a floorplan without a Simulationsplan. The user creates one in the editor (page tabs → + Add → Simulationsplan).`,
      );
    }
    const state = st();
    let lookup = speakerDeviceLookup(state);
    const page = resolveSimulationPage(own, state.pages, (sym) => Boolean(lookup(sym.deviceNodeId ?? "", sym)?.isSpeaker));
    // The makers' data files arrive on demand; a plan that was never on screen has not
    // asked for them yet.
    const brands = new Set<AcousticsBrand>();
    for (const sym of page.symbols) {
      const brand = lookup(sym.deviceNodeId ?? "", sym)?.brand as AcousticsBrand | undefined;
      if (brand) brands.add(brand);
    }
    if (brands.size) {
      await loadSpeakerAcoustics(brands).catch(() => undefined);
      lookup = speakerDeviceLookup(st());
    }
    const key = planSplKey({ ...page, splMap: { ...DEFAULT_SPL_MAP, ...(page.splMap ?? {}), visible: true }, hidePlanning: false }, lookup);
    const speakerSymbols = page.symbols.filter((sym) => lookup(sym.deviceNodeId ?? "", sym)?.isSpeaker);
    const head = { pageId: own.id, label: own.label, simulationOf: own.simulationOf, mapShownInEditor: Boolean(own.splMap?.visible) };
    if (!key) {
      return { ...head, speakerCount: speakerSymbols.length, note: "No loudspeaker with acoustic data on this plan (or all hidden) — there is no level to report." };
    }
    const wanted = Array.isArray(points) ? points.slice(0, 50) : [];
    const pointsMm = wanted.map((raw, i) => {
      const p = (raw ?? {}) as { xM?: unknown; yM?: unknown };
      if (typeof p.xM !== "number" || typeof p.yM !== "number") throw new CommandError(`points[${i}] needs xM and yM in metres.`);
      return realMToPaper(page, p.xM, p.yM);
    });
    const nameOf = (sym: FloorplanSymbol): string => {
      const node = sym.deviceNodeId ? state.nodes.find((n) => n.id === sym.deviceNodeId) : undefined;
      const data = node && node.type === "device" ? (node.data as DeviceData) : undefined;
      const group = page.groups.find((g) => g.id === sym.groupId);
      const template =
        (data?.templateId ? getTemplateById(data.templateId, state.customTemplates) : undefined) ??
        (group?.templateId ? getTemplateById(group.templateId, state.customTemplates) : undefined);
      return [data?.manufacturer ?? template?.manufacturer, data?.modelNumber ?? data?.model ?? template?.modelNumber].filter((v) => v && v.trim()).join(" ").trim()
        || data?.label || template?.label || group?.label || "";
    };
    return { ...head, ...simulationSummary(page, key, lookup, nameOf, (pos) => paperToRealM(page, pos), pointsMm) };
  },

  sync_floorplan_lines: (params) => {
    const { pageId } = (params ?? {}) as unknown as FloorplanPageRef;
    const page = requireFloorplan(pageId);
    const state = st();
    const amps = amplifiersOnSchematic(state.nodes, state.edges);
    if (amps.length === 0) throw new CommandError("No amplifier on the schematic — a device that is not a speaker and has speaker-level output ports. Wire amplifier outputs to the speakers first.");
    const res = st().syncFloorplanLines(page.id);
    const after = st();
    const report = computeLineLoads(requireFloorplan(page.id), after.nodes, after.edges, loadSpecLookup(after));
    return { pageId: page.id, addedLineNos: res.addedLineNos, relabeledCount: res.relabeledCount, lines: report.rows.map(lineRowSummary) };
  },

  update_floorplan_line: (params) => {
    const p = (params ?? {}) as unknown as UpdateFloorplanLineParams;
    const page = requireFloorplan(p.pageId);
    const lineNo = requireText(p.lineNo, "lineNo");
    const line = planLines(page).find((l) => l.lineNo === lineNo);
    if (!line) throw new CommandError(`No line "${lineNo}" on floorplan "${page.id}". Call list_floorplan_lines first.`);
    const patch: Partial<Omit<FloorplanLine, "lineNo">> & { newLineNo?: string } = {};
    if (p.newLineNo !== undefined) {
      const next = requireText(p.newLineNo, "newLineNo");
      if (next !== lineNo && planLines(page).some((l) => l.lineNo === next)) throw new CommandError(`Line "${next}" already exists on this floorplan.`);
      patch.newLineNo = next;
    }
    if (p.ampDeviceId !== undefined || p.ampPort !== undefined) {
      if (p.ampDeviceId === null || p.ampPort === null) {
        patch.ampNodeId = undefined;
        patch.ampPortId = undefined;
      } else {
        const ampNode = requireDevice(String(p.ampDeviceId ?? line.ampNodeId ?? ""));
        const outputs = speakerLevelOutputs(ampNode.data as DeviceData);
        if (outputs.length === 0) throw new CommandError(`"${(ampNode.data as DeviceData).label}" has no speaker-level output ports — it cannot feed a line.`);
        const wanted = p.ampPort !== undefined ? String(p.ampPort).trim() : line.ampPortId;
        const port = outputs.find((o) => o.id === wanted) ?? outputs.find((o) => o.label.trim().toLowerCase() === (wanted ?? "").toLowerCase());
        if (!port) throw new CommandError(`No speaker-level output "${wanted}" on "${(ampNode.data as DeviceData).label}". Outputs: ${outputs.map((o) => `${o.label} (${o.id})`).join(", ")}.`);
        const taken = planLines(page).find((l) => l.lineNo !== lineNo && l.ampNodeId === ampNode.id && l.ampPortId === port.id);
        if (taken) throw new CommandError(`Channel "${port.label}" of "${(ampNode.data as DeviceData).label}" already feeds line "${taken.lineNo}".`);
        patch.ampNodeId = ampNode.id;
        patch.ampPortId = port.id;
      }
    }
    if (p.mode !== undefined) {
      if (!(SPEAKER_LINE_MODES_WIRE as readonly string[]).includes(String(p.mode))) throw new CommandError(`mode must be one of ${SPEAKER_LINE_MODES_WIRE.join(", ")}.`);
      patch.mode = p.mode as SpeakerLineMode;
    }
    if (p.tapW !== undefined) {
      if (p.tapW === null) patch.tapW = undefined;
      else if (typeof p.tapW !== "number" || !Number.isFinite(p.tapW) || p.tapW <= 0) throw new CommandError("tapW must be a positive number of watts, or null.");
      else patch.tapW = p.tapW;
    }
    if (p.bridged !== undefined) {
      if (typeof p.bridged !== "boolean") throw new CommandError("bridged must be true or false.");
      patch.bridged = p.bridged ? true : undefined;
    }
    if (p.name !== undefined) patch.name = p.name === null ? undefined : String(p.name).trim() || undefined;
    if (Object.keys(patch).length === 0) throw new CommandError("Nothing to update — pass at least one line property.");
    st().updateFloorplanLine(page.id, lineNo, patch);
    const state = st();
    const report = computeLineLoads(requireFloorplan(page.id), state.nodes, state.edges, loadSpecLookup(state));
    const row = report.rows.find((r) => r.line.lineNo === (patch.newLineNo ?? lineNo));
    if (!row) throw new CommandError(`Line "${patch.newLineNo ?? lineNo}" vanished during the update.`);
    return lineRowSummary(row);
  },

  speaker_load_report: (params) => {
    const { pageId } = (params ?? {}) as unknown as SpeakerLoadReportParams;
    const state = st();
    const page = pageId !== undefined ? requireFloorplan(pageId) : undefined;
    const amps = amplifiersOnSchematic(state.nodes, state.edges);
    const results = computeAmplifierLoads(amps, page?.lines, state.nodes, loadSpecLookup(state));
    return {
      pageId: page?.id,
      amplifierCount: amps.length,
      amplifiers: amplifierSummaries(results),
      hint: amps.length === 0 ? "No amplifier with speaker-level outputs on the schematic." : undefined,
    };
  },

  // --- FACE: layout (SPEC-schaltplan-layout.md) ------------------------------------
  add_rack_to_room: (params) => {
    const { roomId, name, heightU, rackType, x, y } = (params ?? {}) as unknown as AddRackToRoomParams;
    const room = st().nodes.find((n) => n.id === roomId);
    if (!room || room.type !== "room") throw new CommandError(`No room found with id "${roomId}".`);
    if (typeof name !== "string" || !name.trim()) throw new CommandError("name is required (e.g. \"Wandschrank Technik\").");
    // All racks share one rack-elevation page, side by side — like the editor does. Creating
    // that page switches the editor to it; switch back so Claude never pulls the view away.
    const pageBefore = st().activePage;
    const pageId = rackPages()[0]?.id;
    const rack = handlers.create_rack({ label: name.trim(), heightU, rackType, ...(pageId ? { pageId } : { pageLabel: "Racks" }) }) as {
      pageId: string;
      rackId: string;
      heightU: number;
      rackType: string;
    };
    const box = handlers.create_room({
      label: name.trim(),
      x: x ?? RACK_BOX_PAD,
      y: y ?? RACK_BOX_TOP,
      width: 208,
      height: 160,
      parentRoomId: roomId,
    }) as { roomId: string };
    st().toggleEquipmentRack(box.roomId);
    st().linkRoomToRack(box.roomId, rack.pageId, rack.rackId);
    if (pageBefore && st().activePage !== pageBefore) st().setActivePage(pageBefore);
    return {
      rackRoomId: box.roomId,
      rackId: rack.rackId,
      pageId: rack.pageId,
      name: name.trim(),
      heightU: rack.heightU,
      rackType: rack.rackType,
      hint: "Put devices in with place_device_in_rack (rackId, uPosition) — they land in the rack elevation and in this box.",
    };
  },

  arrange_room: (params) => {
    const { roomId, margin } = (params ?? {}) as unknown as ArrangeRoomParams;
    requireRoom(roomId);
    const m = validateGridAmount(margin, "margin", 16, 160);
    st().beforeBigAction("Arrange room");
    // Positions with the new margin; it is written after the undo point so one undo takes both back.
    const nodes = m === undefined ? st().nodes : withRoomMargin(st().nodes, roomId, m);
    const positions = arrangeRoom(nodes, st().edges, roomId);
    st().setNodePositions(positions); // the one undo step; fitting below rides along
    if (m !== undefined) useSchematicStore.setState({ nodes: withRoomMargin(st().nodes, roomId, m) });
    const size = fitRooms(roomId, true);
    return {
      roomId, moved: Object.keys(positions).length, size, margin: roomMarginOf(roomId),
      hint: "check_layout next; then arrange_rooms if rooms now overlap.",
    };
  },

  fit_room: (params) => {
    const { roomId, margin } = (params ?? {}) as unknown as FitRoomParams;
    requireRoom(roomId);
    const m = validateGridAmount(margin, "margin", 16, 160);
    st().beforeBigAction("Fit room");
    const s = st();
    s.resizeRoom(roomId, nodeSizeOf(roomId), { skipUndo: false }); // undo point with the current size
    if (m !== undefined) useSchematicStore.setState({ nodes: withRoomMargin(st().nodes, roomId, m) });
    const size = fitRooms(roomId, true);
    return { roomId, size, margin: roomMarginOf(roomId) };
  },

  rename_room: (params) => {
    const { roomId, label } = (params ?? {}) as unknown as RenameRoomParams;
    requireRoom(roomId);
    if (typeof label !== "string" || label.trim() === "") throw new CommandError("label is required (a non-empty room name).");
    st().updateRoomLabel(roomId, label.trim());
    return { roomId, label: label.trim() };
  },

  dissolve_room: (params) => {
    const { roomId } = (params ?? {}) as unknown as DissolveRoomParams;
    const room = requireRoom(roomId);
    const data = room.data as RoomData;
    const label = data.label ?? roomId;
    if (data.isEquipmentRack && data.linkedRackId) {
      throw new CommandError(
        `"${label}" is the box of a rack, linked to its rack elevation — keep it. To show its gear side by side instead of stacked, use arrange_room on it.`,
      );
    }
    if (data.locked) {
      throw new CommandError(`"${label}" is locked — the user locked it on purpose. Ask them to unlock it (right-click the room) first.`);
    }
    const released = st().nodes.filter((n) => n.parentId === roomId).map((n) => n.id);
    const outer = room.parentId;
    // deleteNode is the editor's own Delete: one undo step, content keeps its place on the
    // canvas, connections stay, a linked rack loses only its link. It drops the content to the
    // top level, so inside a location let geometry put it back into the room around it.
    st().deleteNode(roomId);
    if (outer) for (const id of released) st().reparentNode(id, absolutePositionOf(id), { skipUndo: true });
    return {
      roomId,
      label,
      released,
      movedInto: outer ?? null,
      ...(data.linkedRackId ? { note: "The rack elevation stays; it is no longer linked to a room (add_rack_to_room creates a new box)." } : {}),
      hint: "Put the released devices into their locations (place_device_in_room), then check_layout.",
    };
  },

  render_schematic: async (params) => {
    const { roomId, maxSize } = (params ?? {}) as RenderSchematicParams;
    if (roomId !== undefined) requireRoom(roomId);
    if (maxSize !== undefined && (typeof maxSize !== "number" || !Number.isFinite(maxSize) || maxSize < 300 || maxSize > 4000)) {
      throw new CommandError("maxSize must be a number of pixels between 300 and 4000.");
    }
    if (!st().nodes.some((n) => !n.hidden)) throw new CommandError("The schematic is empty — there is nothing to show yet.");
    const bounds = renderBounds(st().nodes, roomId, st().routedEdges);
    // The canvas exists only while the schematic page is shown: show it for the picture, then go back.
    const pageBefore = st().activePage;
    if (pageBefore !== "schematic") st().setActivePage("schematic");
    try {
      let ratio = renderPixelRatio(bounds, maxSize ?? RENDER_MAX_SIZE);
      for (let attempt = 1; ; attempt++) {
        const blob = await captureSchematicPng(bounds, ratio);
        if (blob.size <= RENDER_MAX_BYTES || attempt === 4) {
          if (blob.size > RENDER_HARD_MAX_BYTES) {
            throw new CommandError("The picture is too large to send — pass roomId to show one room at a time.");
          }
          return {
            image: { mimeType: "image/png", data: await blobToBase64(blob) },
            width: Math.round(bounds.width * ratio),
            height: Math.round(bounds.height * ratio),
            bytes: blob.size,
            ...(roomId ? { roomId } : {}),
          };
        }
        // PNG size grows with the pixel count: shrink both sides by the square root, with room to spare.
        ratio *= Math.sqrt(RENDER_MAX_BYTES / blob.size) * 0.9;
      }
    } catch (err) {
      if (err instanceof CommandError) throw err;
      throw new CommandError(`Could not render the schematic: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (pageBefore !== "schematic") st().setActivePage(pageBefore);
    }
  },

  choose_port_sides: (params) => {
    const { connectionIds } = (params ?? {}) as ChoosePortSidesParams;
    if (connectionIds !== undefined) {
      if (!Array.isArray(connectionIds)) throw new CommandError("connectionIds must be a list of connection ids.");
      const known = new Set(st().edges.map((e) => e.id));
      const unknown = connectionIds.filter((id) => !known.has(id));
      if (unknown.length) throw new CommandError(`Unknown connection id(s): ${unknown.join(", ")}.`);
    }
    const changes = choosePortSides(st().nodes, st().edges, connectionIds);
    if (changes.length) st().setConnectionHandles(changes);
    return {
      changed: changes.map((c) => ({ connectionId: c.id, sourceHandle: c.sourceHandle, targetHandle: c.targetHandle })),
      hint: changes.length ? "route_connections next — the lines follow the new sides." : "Every two-sided port already faces its counterpart.",
    };
  },

  renumber_ports: (params) => {
    const { deviceId } = (params ?? {}) as unknown as RenumberPortsParams;
    const device = requireDevice(deviceId);
    const ports = new Map(((device.data as DeviceData).ports ?? []).map((p) => [p.id, p.label] as const));
    const labelOf = (handle: string | null | undefined) => ports.get(String(handle ?? "").replace(/-(in|out)$/, "")) ?? String(handle);
    const edges = st().edges;
    const renumbered = renumberPorts(st().nodes, edges, deviceId);
    // Then each moved line leaves on the side facing its counterpart — one undo step for both.
    const moved = edges.map((e) => {
      const c = renumbered.find((x) => x.id === e.id);
      return c ? { ...e, sourceHandle: c.sourceHandle, targetHandle: c.targetHandle } : e;
    });
    const atDevice = moved.filter((e) => e.source === deviceId || e.target === deviceId).map((e) => e.id);
    const sides = choosePortSides(st().nodes, moved, atDevice);
    const merged = new Map(renumbered.map((c) => [c.id, c] as const));
    for (const c of sides) merged.set(c.id, c);
    if (merged.size) st().setConnectionHandles([...merged.values()]);
    const portAtDevice = (e: { source: string; sourceHandle?: string | null; targetHandle?: string | null }) =>
      e.source === deviceId ? e.sourceHandle : e.targetHandle;
    return {
      deviceId,
      changed: renumbered.map((c) => {
        const old = edges.find((e) => e.id === c.id)!;
        return { connectionId: c.id, from: labelOf(portAtDevice(old)), to: labelOf(portAtDevice({ ...old, ...c })) };
      }),
      hint: renumbered.length
        ? "Port numbers in the drawing changed — tell the user (patching on site follows the drawing). route_connections next."
        : "The ports already follow the sheet.",
    };
  },

  set_connection_path: (params) => {
    const { connectionId, waypoints } = (params ?? {}) as unknown as SetConnectionPathParams;
    const edge = st().edges.find((e) => e.id === connectionId);
    if (!edge) throw new CommandError(`No connection found with id "${String(connectionId)}".`);
    if (!Array.isArray(waypoints)) throw new CommandError("waypoints must be a list of points { x, y } (empty = back to auto-routing).");
    if (waypoints.length > 50) throw new CommandError("At most 50 waypoints.");
    const snapped = waypoints.map((p, i) => {
      const pos = validatePosition((p as { x?: unknown })?.x, (p as { y?: unknown })?.y);
      if (!pos.ok) throw new CommandError(`Waypoint ${i + 1}: ${pos.error}`);
      return { x: Math.round(pos.position.x / GRID_SIZE) * GRID_SIZE, y: Math.round(pos.position.y / GRID_SIZE) * GRID_SIZE };
    });
    // Every leg between two points straight: add the corner where two points are not on one line
    // (horizontal first). The router keeps a straight leg exactly, unless it runs into a device or text.
    const path: { x: number; y: number }[] = [];
    for (const p of snapped) {
      const prev = path[path.length - 1];
      if (prev && prev.x !== p.x && prev.y !== p.y) path.push({ x: p.x, y: prev.y });
      if (!prev || prev.x !== p.x || prev.y !== p.y) path.push(p);
    }
    if (path.length > 60) throw new CommandError("Too many points once the corners are added — give fewer, on one line each.");
    if (path.length) st().setManualWaypoints(edge.id, path);
    else st().clearManualWaypoints(edge.id);
    return {
      connectionId: edge.id,
      waypoints: path,
      hint: snapped.length
        ? "The router keeps this path. route_connections leaves it alone unless you name the connection; check_layout and render_schematic show how it runs."
        : "The line is back with the auto-routing — route_connections lays it.",
    };
  },

  arrange_rooms: (params) => {
    const { order } = (params ?? {}) as ArrangeRoomsParams;
    if (order !== undefined) {
      if (!Array.isArray(order)) throw new CommandError("order must be a list of room ids.");
      for (const id of order) {
        const room = requireRoom(id);
        if (room.parentId) throw new CommandError(`"${id}" is inside another room — order only lists top-level rooms.`);
      }
    }
    const gap = validateGridAmount((params as ArrangeRoomsParams | undefined)?.gap, "gap", 32, 480);
    st().beforeBigAction("Arrange rooms");
    const positions = arrangeRooms(st().nodes, order, st().edges, gap);
    st().setNodePositions(positions);
    return { moved: Object.keys(positions).length, hint: "route_connections next (lines follow the new positions), then check_layout." };
  },

  route_connections: async (params) => {
    const { connectionIds, waitMs } = (params ?? {}) as RouteConnectionsParams;
    if (connectionIds !== undefined) {
      if (!Array.isArray(connectionIds)) throw new CommandError("connectionIds must be a list of connection ids.");
      const known = new Set(st().edges.map((e) => e.id));
      const unknown = connectionIds.filter((id) => !known.has(id));
      if (unknown.length) throw new CommandError(`Unknown connection id(s): ${unknown.join(", ")}.`);
    }
    st().beforeBigAction("Route connections");
    const before = st().routedEdges;
    if (connectionIds?.length) st().clearEdgeWaypoints(connectionIds);
    if (!st().autoRoute) st().toggleAutoRoute();
    await settledRoutes(before, waitMs);
    const routes = st().routedEdges;
    const edges = st().edges;
    const ownKept = edges.filter((e) => e.data?.manualWaypoints?.length && !e.data?.autoRouteWaypoints).length;
    return {
      autoRoute: true,
      newRoutes: routes !== before,
      routed: edges.filter((e) => (routes[e.id]?.waypoints?.length ?? 0) >= 2).length,
      unrouted: edges.filter((e) => (routes[e.id]?.waypoints?.length ?? 0) < 2).length,
      keptOwnWaypoints: ownKept,
      hint: ownKept
        ? `${ownKept} connection(s) keep the user's own waypoints; name them in connectionIds only if the user wants them re-laid.`
        : undefined,
    };
  },

  straighten_lines: async (params) => {
    const { roomId, waitMs } = (params ?? {}) as StraightenLinesParams;
    if (roomId !== undefined) requireRoom(roomId);
    const maxShift = validateGridAmount((params as StraightenLinesParams | undefined)?.maxShift, "maxShift", 16, 160) ?? STRAIGHTEN_MAX_SHIFT;
    const s = st();
    if (s.edges.length && !s.edges.some((e) => (s.routedEdges[e.id]?.waypoints?.length ?? 0) >= 2)) {
      throw new CommandError("No line is routed yet — route_connections first; straighten_lines works from the routed lines.");
    }
    const moves = straightenLines(s.nodes, s.edges, s.routedEdges, { maxShift, roomId });
    if (!moves.length) return { moved: [], hint: "No line could be straightened by moving a device a little — check_layout next." };
    s.beforeBigAction("Straighten lines");
    const byId = new Map(s.nodes.map((n) => [n.id, n] as const));
    const positions = Object.fromEntries(moves.map((m) => {
      const n = byId.get(m.id)!;
      return [m.id, { x: n.position.x, y: n.position.y + m.dy }];
    }));
    if (!s.autoRoute) s.toggleAutoRoute();
    s.setNodePositions(positions); // one undo step
    await settledRoutes(s.routedEdges, waitMs);
    return {
      moved: moves.map((m) => ({ deviceId: m.id, label: String((byId.get(m.id)?.data as { label?: string })?.label ?? m.id), dy: m.dy, straightens: m.straightens })),
      hint: "Devices moved and lines re-routed — check_layout next.",
    };
  },

  check_layout: (params) => {
    const { roomId } = (params ?? {}) as CheckLayoutParams;
    if (roomId !== undefined) {
      const room = st().nodes.find((n) => n.id === roomId);
      if (!room || room.type !== "room") throw new CommandError(`No room found with id "${roomId}".`);
    }
    const s = st();
    const findings = checkLayout(s.nodes, s.edges, s.routedEdges, { roomId });
    const summary: Record<string, number> = {};
    for (const f of findings) summary[f.kind] = (summary[f.kind] ?? 0) + 1;
    // FACE: the network checks (SPEC-netzwerk-vlan.md, G), for the whole drawing.
    const network = roomId === undefined ? netzPruefung(s.nodes, s.edges, s.netzwerk) : [];
    return {
      clean: findings.length === 0,
      summary,
      findings,
      ...(network.length ? { network } : {}),
      hint: findings.length
        ? "Fix overlap/outside/room_overlap first (arrange_room, fit_room, arrange_rooms), then route_connections, then check again."
        : network.some((b) => b.stufe === "fehler")
          ? "The layout is clean, but the network has errors (network): fix VLANs or switch ports in the drawing."
          : undefined,
    };
  },

  // --- FACE: Odoo drawings (SPEC-cloud-bridge.md) ---------------------------------
  get_editor_status: () => editorStatus(),

  open_odoo_drawing: async (params) => {
    const { drawingId, discardChanges } = (params ?? {}) as unknown as OpenOdooDrawingParams;
    requireSignedIn();
    if (!Number.isInteger(drawingId) || drawingId <= 0) throw new CommandError("drawingId muss eine Zahl sein (aus schaltplan_zeichnungen).");
    guardUnsaved(discardChanges);
    // …and once more right before replacing: the download may take a while, the user may draw on.
    await openOdooDrawing(drawingId, { beforeReplace: () => guardUnsaved(discardChanges) });
    return editorStatus();
  },

  save_odoo_drawing: async (params) => {
    const { force } = (params ?? {}) as unknown as SaveOdooDrawingParams;
    requireSignedIn();
    const ref = st().odooDrawing;
    if (!ref) {
      throw new CommandError(
        "Der Schaltplan im Tab ist keine Odoo-Zeichnung. Zum Ablegen an einem Projekt new_odoo_drawing mit keepContent: true verwenden.",
      );
    }
    try {
      await saveOdooDrawing({ force: force === true });
    } catch (err) {
      if (err instanceof StaleError) {
        throw new CommandError(
          `Nicht gespeichert: ${err.writtenBy ?? "Jemand"} hat „${ref.name}“ am ${err.writeDate} (UTC) gespeichert, nachdem sie hier geöffnet wurde. ` +
            "Nur wenn der Nutzer das ausdrücklich will, mit force: true überschreiben.",
        );
      }
      if (err instanceof LockedError) {
        throw new CommandError(
          err.holder
            ? `Nicht gespeichert: ${err.holder.sameUser ? "Du selbst (in einem anderen Tab)" : err.holder.name} bearbeitet „${ref.name}“ gerade. Warten oder mit new_odoo_drawing und keepContent: true unter neuem Namen ablegen.`
            : `Nicht gespeichert: Dieser Tab hat „${ref.name}“ nicht zum Bearbeiten offen.`,
        );
      }
      throw err;
    }
    const saved = st().odooDrawing ?? ref;
    return { saved: true, drawingId: saved.drawingId, name: saved.name, projectName: saved.projectName, savedAt: saved.baseWriteDate };
  },

  new_odoo_drawing: async (params) => {
    const { projectId, name, keepContent, discardChanges } = (params ?? {}) as unknown as NewOdooDrawingParams;
    requireSignedIn();
    if (!Number.isInteger(projectId) || projectId <= 0) throw new CommandError("projectId muss eine Zahl sein (die Odoo-Projekt-ID).");
    if (typeof name !== "string" || !name.trim()) throw new CommandError("name fehlt — wie soll die Zeichnung heißen?");
    if (!keepContent) {
      guardUnsaved(discardChanges);
      st().newSchematic();
    }
    await createOdooDrawing(projectId, name);
    return editorStatus();
  },

  // --- FACE: Verteiler pages (SPEC-verteiler-mcp.md) — handlers in src/mcpVerteiler.ts ---
  ...verteilerHandlers,
};

// --- FACE: helpers for the Odoo commands ---------------------------------------------

function requireSignedIn() {
  if (!useFaceSession.getState().user) {
    throw new CommandError("Nicht mit Odoo angemeldet — im Tab oben rechts anmelden.");
  }
}

/** Refuse to replace content the user would lose: unsaved changes to the open Odoo drawing,
 *  or anything on a canvas that is not an Odoo drawing at all (it lives only in this browser). */
function guardUnsaved(discardChanges: boolean | undefined) {
  if (discardChanges === true) return;
  const s = st();
  if (s.odooDrawing) {
    if (isChangedSinceOdooSave()) {
      throw new CommandError(
        `„${s.odooDrawing.name}“ hat ungespeicherte Änderungen. Erst save_odoo_drawing — oder, nur wenn der Nutzer sie verwerfen will, discardChanges: true.`,
      );
    }
    return;
  }
  const devices = s.nodes.filter((n) => n.type === "device").length;
  // Floorplan and rack pages (underlay, walls, racks…) are work too, even without a device.
  if (s.nodes.length > 0 || s.edges.length > 0 || s.pages.length > 0) {
    throw new CommandError(
      `Im Tab ist „${s.schematicName}“ offen (${devices} Geräte) und nicht in Odoo gespeichert. ` +
        "Erst mit new_odoo_drawing und keepContent: true an einem Projekt ablegen — oder, nur wenn der Nutzer ihn verwerfen will, discardChanges: true.",
    );
  }
}

function editorStatus() {
  const s = st();
  const ref = s.odooDrawing;
  const presence = useOdooPresence.getState();
  return {
    signedInAs: useFaceSession.getState().user?.name ?? null,
    schematicName: s.schematicName,
    deviceCount: s.nodes.filter((n) => n.type === "device").length,
    odooDrawing: ref
      ? {
          drawingId: ref.drawingId,
          name: ref.name,
          projectId: ref.projectId,
          projectName: ref.projectName,
          // On a quote until the order is confirmed (then Odoo moves it to the project).
          ...(ref.model === "sale.order" ? { onQuote: true } : {}),
          access: presence.role === "editor" ? "edit" : presence.role === "viewer" ? "read" : "unknown",
          editedBy: presence.role === "viewer" && presence.holder ? (presence.holder.sameUser ? "du selbst, in einem anderen Tab" : presence.holder.name) : undefined,
          alsoOpenBy: presence.viewers.length ? presence.viewers : undefined,
          unsavedChanges: isChangedSinceOdooSave(),
          lastSaved: ref.baseWriteDate,
        }
      : null,
  };
}

function channelSummary(c: ChannelLoadResult) {
  const r1 = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * 10) / 10);
  return {
    mode: c.mode,
    modeLabel: LINE_MODE_LABELS[c.mode],
    ...(c.bridged ? { bridged: true } : {}),
    speakerCount: c.speakerCount,
    speakersWithoutData: c.speakersWithoutData,
    requestedW: Math.round(c.requestedW),
    averageW: r1(c.averageW),
    impedanceOhm: r1(c.impedanceOhm),
    minImpedanceOhm: r1(c.minImpedanceOhm),
    peakVoltageV: r1(c.peakVoltageV),
    peakCurrentA: r1(c.peakCurrentA),
    headroomDb: r1(c.headroomDb),
    limitedBy: c.limitedBy,
    limitedByLabel: c.limitedBy ? LOAD_LIMITER_LABELS[c.limitedBy] : undefined,
    headroomByLimitDb: Object.fromEntries(Object.entries(c.headroom).map(([k, v]) => [k, r1(v)])),
    status: c.status,
  };
}

function lineRowSummary(row: LineLoadRow) {
  return {
    lineNo: row.line.lineNo,
    name: row.line.name,
    ampDeviceId: row.line.ampNodeId,
    ampDeviceLabel: row.channel?.ampLabel,
    ampPortId: row.line.ampPortId,
    ampPortLabel: row.channel?.portLabel,
    channel: row.channel ? channelShortLabel(row.channel) : undefined,
    channelIndex: row.channel?.channelIndex,
    mode: row.line.mode ?? row.load?.mode,
    bridged: row.line.bridged ?? false,
    tapW: row.line.tapW,
    placedCount: row.placedCount,
    wiredCount: row.wiredCount,
    wiredSpeakerIds: row.channel?.speakerNodeIds ?? [],
    load: row.load ? channelSummary(row.load) : undefined,
    amplifierHasLoadData: row.amp?.hasSpec ?? false,
  };
}

function amplifierSummaries(results: Map<string, { amplifier: { nodeId: string; label: string; channels: { portId: string; portLabel: string; channelIndex: number; speakerNodeIds: string[] }[] }; result: AmplifierLoadResult }>) {
  const r1 = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * 10) / 10);
  return [...results.values()].map(({ amplifier, result }) => ({
    deviceId: amplifier.nodeId,
    label: amplifier.label,
    hasLoadData: result.hasSpec,
    status: result.status,
    totalRequestedW: Math.round(result.totalRequestedW),
    totalAverageW: r1(result.totalAverageW),
    poolBurstHeadroomDb: r1(result.poolBurstHeadroomDb),
    poolAverageHeadroomDb: r1(result.poolAverageHeadroomDb),
    limits: result.limits
      ? {
          channels: result.limits.channels, totalRatedW: result.limits.totalRatedW, maxBurstPerChannelW: result.limits.maxBurstPerChannelW,
          maxBurstTotalW: result.limits.maxBurstTotalW, maxAvgTotalW: r1(result.limits.maxAvgTotalW), peakVoltageV: r1(result.limits.peakVoltageV),
          peakCurrentA: r1(result.limits.peakCurrentA), minImpedanceOhm: result.limits.minImpedanceOhm,
          modes: (["lo-z", "70v", "100v"] as const).filter((m) => (m === "lo-z" ? result.limits!.supportsLoZ : m === "70v" ? result.limits!.supports70V : result.limits!.supports100V)),
        }
      : undefined,
    channels: amplifier.channels.map((ch, i) => ({
      portId: ch.portId, portLabel: ch.portLabel, channel: channelShortLabel(ch), channelIndex: ch.channelIndex,
      speakerIds: ch.speakerNodeIds, ...channelSummary(result.channels[i]),
    })),
  }));
}

// ---------------------------------------------------------------------------
// Connection controller — a singleton driven by the useMcpBridge() hook.
// ---------------------------------------------------------------------------

const LOOPBACK_BLOCKED =
  "The browser blocks this page from reaching your computer. Allow “Local network access” in the site settings (icon left of the address), then reload.";

/** The names Chrome has used for its Local Network Access permission. */
const LOOPBACK_PERMISSIONS = ["loopback-network", "local-network-access"];

async function loopbackPermission(): Promise<PermissionState | null> {
  for (const name of LOOPBACK_PERMISSIONS) {
    try {
      return (await navigator.permissions.query({ name: name as PermissionName })).state;
    } catch {
      /* not a permission this browser knows — try the next name */
    }
  }
  return null;
}

/**
 * Chrome's Local Network Access check stops a page served from a real host from
 * opening a WebSocket to 127.0.0.1 — silently, without asking the user. A plain
 * fetch to the same address does raise the permission prompt, and once the site
 * is allowed the socket goes through. So ask with a fetch first: the MCP server
 * answers it with 426 (no upgrade), which is all the request is for. The promise
 * stays open while the prompt waits for an answer.
 *
 * "denied" only when the browser refuses; a server that isn't running is left to
 * the socket attempt, which reports it the usual way.
 */
async function requestLoopbackAccess(port: number): Promise<"granted" | "denied"> {
  if (typeof navigator === "undefined" || !navigator.permissions) return "granted";
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") return "granted";
  const before = await loopbackPermission();
  if (before === null || before === "granted") return "granted";
  if (before === "prompt") setStatus("connecting", "Waiting for the browser’s permission to reach this computer…");
  try {
    await fetch(`http://127.0.0.1:${port}/`, {
      mode: "no-cors",
      cache: "no-store",
      targetAddressSpace: "loopback",
    } as RequestInit);
  } catch {
    /* refused, or nothing listening — the permission state tells which */
  }
  return (await loopbackPermission()) === "granted" ? "granted" : "denied";
}

class BridgeController {
  private ws: WebSocket | null = null;
  private enabled = false;
  private token = "";
  private port = DEFAULT_BRIDGE_PORT;
  private clientId =
    typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `tab-${Date.now()}`;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private backoffMs = 1000;
  /** Set when pairing was refused (bad token / superseded) so we stop retrying. */
  private halted = false;
  /** Bumped by stop(), so a permission request still waiting for the user can
   *  tell that the bridge was switched off or restarted meanwhile. */
  private generation = 0;
  private askingAccess = false;

  /** (Re)start with the latest settings. Idempotent for unchanged inputs. */
  start(token: string, port: number) {
    if (this.enabled && this.token === token && this.port === port && (this.ws || this.reconnectTimer || this.askingAccess)) {
      return; // already running with the same config (StrictMode-safe)
    }
    this.stop();
    this.enabled = true;
    this.token = token;
    this.port = port || DEFAULT_BRIDGE_PORT;
    this.halted = false;
    this.backoffMs = 1000;
    this.connect();
  }

  stop() {
    this.enabled = false;
    this.generation++;
    this.askingAccess = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onopen = this.ws.onmessage = this.ws.onclose = this.ws.onerror = null;
      try {
        this.ws.close();
      } catch {
        /* ignore */
      }
      this.ws = null;
    }
    setStatus("off");
  }

  private scheduleReconnect() {
    if (!this.enabled || this.halted) return;
    this.reconnectTimer = setTimeout(() => this.connect(), this.backoffMs);
    this.backoffMs = Math.min(this.backoffMs * 2, 15000);
  }

  private connect() {
    if (!this.enabled || this.halted) return;
    setStatus("connecting");
    const generation = this.generation;
    this.askingAccess = true;
    void requestLoopbackAccess(this.port).then((access) => {
      if (generation !== this.generation) return;
      this.askingAccess = false;
      if (access === "denied") {
        setStatus("error", LOOPBACK_BLOCKED);
        this.scheduleReconnect();
        return;
      }
      this.openSocket();
    });
  }

  private openSocket() {
    let ws: WebSocket;
    try {
      ws = new WebSocket(`ws://127.0.0.1:${this.port}`);
    } catch {
      setStatus("error", "Could not open a connection.");
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: "hello",
          token: this.token,
          protocolVersion: PROTOCOL_VERSION,
          clientId: this.clientId,
          schematicName: st().schematicName,
        }),
      );
    };

    ws.onmessage = (ev) => this.onMessage(ev);

    ws.onerror = () => {
      setStatus("error", "Connection error — is the MCP server running?");
    };

    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      if (this.enabled && !this.halted) {
        setStatus("connecting", "Reconnecting…");
        this.scheduleReconnect();
      }
    };
  }

  private async onMessage(ev: MessageEvent) {
    let msg: BridgeServerMessage;
    try {
      msg = JSON.parse(typeof ev.data === "string" ? ev.data : "");
    } catch {
      return;
    }
    if (msg.type === "hello_ack") {
      if (msg.ok) {
        this.backoffMs = 1000;
        setStatus("connected");
      } else {
        this.halted = true;
        setStatus("error", msg.reason ?? "Pairing refused.");
      }
      return;
    }
    if (msg.type === "superseded") {
      this.halted = true;
      setStatus("error", msg.reason ?? "Another tab took the AI connection.");
      return;
    }
    if (msg.type === "command") {
      const { requestId, command, params } = msg;
      const answer = await runCommand(command, params ?? {});
      this.ws?.send(JSON.stringify({ type: "response", requestId, ...answer }));
    }
  }
}

export const mcpBridge = new BridgeController();

export type CommandAnswer = { ok: true; result: unknown } | { ok: false; error: string };

/** Commands that only look: by name (get_, list_, search_, check_, render_) or listed here. */
const READ_ONLY_PREFIXES = ["get_", "list_", "search_", "check_", "render_"];
const READ_ONLY_COMMANDS = new Set(["speaker_load_report"]);
/** Commands about the Odoo document, not its content: opening refuses to drop unsaved work,
 *  saving makes its own point in the backend, a new drawing starts elsewhere. */
const DOCUMENT_COMMANDS = new Set(["open_odoo_drawing", "save_odoo_drawing", "new_odoo_drawing"]);

/** Does this command change the open drawing's content? Then a version point comes first
 *  (SPEC-zeichnung-versionen). */
export function commandChangesDrawing(command: string): boolean {
  return (
    !READ_ONLY_COMMANDS.has(command) &&
    !DOCUMENT_COMMANDS.has(command) &&
    !READ_ONLY_PREFIXES.some((p) => command.startsWith(p))
  );
}

/** Run one command through the handlers — the same for the local and the Odoo way in. */
export async function runCommand(command: string, params: Record<string, unknown>): Promise<CommandAnswer> {
  const handler = (handlers as Record<string, (p: Record<string, unknown>) => unknown>)[command];
  if (!handler) return { ok: false, error: `Unknown command "${command}".` };
  // Before Claude's first change (and after 10 quiet minutes): keep the state as a version.
  // Synchronous snapshot, upload in the background — the command does not wait.
  if (commandChangesDrawing(command)) void beforeClaudeChange();
  try {
    return { ok: true, result: await handler(params) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

const SIGN_IN_FIRST = "Sign in with Odoo first (top right).";
export const SUPERSEDED = "Another tab took the AI connection.";
export const BOUND_ELSEWHERE = "Claude is connected to another tab.";

type RelayMessage =
  | { type: "command"; requestId: string; command: string; params?: Record<string, unknown> }
  | { type: "superseded" };

/**
 * FACE: the Odoo-connector way in (SPEC-cloud-bridge.md). Says hello to the FACE backend,
 * then keeps exactly one long poll open. The next poll starts right after an answer — not
 * on a timer, which Chrome throttles in background tabs; only errors wait before retrying.
 * Commands run without holding up the poll, so a slow one doesn't make the tab look gone.
 */
class RelayBridge {
  private enabled = false;
  /** Bumped by start()/stop(); a loop that sees another generation ends. */
  private generation = 0;
  private abort: AbortController | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private backoffMs = 1000;
  /** Whether the backend has this tab bound — then leaving says bye. */
  private bound = false;
  private listening = false;
  /** Set by an explicit switch-on in this tab: only that may push out another tab. A page load
   *  or reload must not silently take Claude away from the tab it is working in. */
  private takeOverNext = false;
  private takeOver = false;

  armTakeOver() {
    this.takeOverNext = true;
  }

  /** "Connect this tab" after another tab had the connection. */
  takeOverHere() {
    this.stop();
    this.armTakeOver();
    this.start();
  }

  start() {
    if (this.enabled) return; // StrictMode-safe
    if (!this.listening && typeof window !== "undefined") {
      // Closing the tab: say bye so Claude hears "no tab" at once. The loop itself keeps going —
      // a page restored from the back/forward cache gets "unbound" and says hello again.
      window.addEventListener("pagehide", () => this.bye());
      this.listening = true;
    }
    this.enabled = true;
    this.generation++;
    this.backoffMs = 1000;
    this.takeOver = this.takeOverNext;
    this.takeOverNext = false;
    void this.run(this.generation);
  }

  private bye() {
    if (!this.bound) return;
    this.bound = false;
    void faceApi("/face/bridge/bye", { method: "POST", body: { tabId: getTabId() }, keepalive: true }).catch(() => {});
  }

  stop() {
    this.bye();
    this.enabled = false;
    this.generation++;
    this.abort?.abort();
    this.abort = null;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    setStatus("off");
  }

  private live(generation: number) {
    return this.enabled && generation === this.generation;
  }

  private halt(generation: number, detail: string) {
    if (!this.live(generation)) return;
    this.bound = false; // superseded or signed out: the backend has let go already
    this.enabled = false;
    this.generation++;
    setStatus("error", detail);
  }

  private retry(generation: number) {
    if (!this.live(generation)) return;
    setStatus("connecting", "Reconnecting…");
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.run(generation);
    }, this.backoffMs);
    this.backoffMs = Math.min(this.backoffMs * 2, 15000);
  }

  /** quiet: asking again while another tab has the connection — keep showing that. */
  private async run(generation: number, quiet = false) {
    if (!this.live(generation)) return;
    if (!quiet) setStatus("connecting");
    try {
      await faceApi("/face/bridge/hello", {
        method: "POST",
        body: { tabId: getTabId(), schematicName: st().schematicName, protocolVersion: PROTOCOL_VERSION, takeOver: this.takeOver },
      });
    } catch (err) {
      this.fail(generation, err);
      return;
    }
    this.bound = true;
    if (!this.live(generation)) {
      if (!this.enabled) this.bye(); // switched off while saying hello: don't leave a binding behind
      return;
    }
    setStatus("connected");
    this.backoffMs = 1000;

    while (this.live(generation)) {
      this.abort = new AbortController();
      let msg: RelayMessage | undefined;
      try {
        msg = await faceApi<RelayMessage | undefined>(`/face/bridge/poll?tabId=${encodeURIComponent(getTabId())}`, {
          signal: this.abort.signal,
        });
      } catch (err) {
        if (!this.live(generation)) return;
        if (err instanceof FaceApiError && err.status === 409 && err.body.reason === "unbound") {
          void this.run(generation); // the backend forgot us (restart): hello again
          return;
        }
        this.fail(generation, err);
        return;
      }
      if (!this.live(generation) || !msg) continue;
      if (msg.type === "superseded") {
        this.halt(generation, SUPERSEDED);
        return;
      }
      if (msg.type === "command") void this.answer(msg);
    }
  }

  /** A command that arrived just before the switch went off still runs and is answered — it was
   *  already on its way, and dropping it would leave Claude waiting for the timeout. */
  private async answer(msg: Extract<RelayMessage, { type: "command" }>) {
    const answer = await runCommand(msg.command, msg.params ?? {});
    try {
      await faceApi("/face/bridge/respond", { method: "POST", body: { tabId: getTabId(), requestId: msg.requestId, ...answer } });
    } catch {
      /* the caller times out and says so; the poll loop handles a lost connection */
    }
  }

  private fail(generation: number, err: unknown) {
    if (err instanceof FaceApiError && err.status === 401) {
      this.halt(generation, SIGN_IN_FIRST);
      // The session ended: let the app see it, so signing in again starts the bridge afresh.
      void loadFaceSession();
    } else if (err instanceof FaceApiError && err.status === 409 && err.body.reason === "protocol") this.halt(generation, err.message);
    else if (err instanceof FaceApiError && err.status === 409 && err.body.reason === "bound-elsewhere") {
      // Wait, don't push: the other tab may be in use. If it crashed, the backend lets it go after
      // 40 s and the next quiet hello binds this one. "Connect this tab" takes over right away.
      if (!this.live(generation)) return;
      setStatus("error", BOUND_ELSEWHERE);
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        void this.run(generation, true);
      }, 15_000);
    }
    else this.retry(generation);
  }
}

export const relayBridge = new RelayBridge();

export type BridgeTransport = "off" | "relay" | "websocket";

/** Which way in runs: the Odoo connector (FACE build, signed in) or the local MCP server. */
export function bridgeTransport(s: {
  faceBackend: boolean;
  mode: "odoo" | "local";
  /** The local switch (with token and port). */
  localEnabled: boolean;
  /** The Odoo-connector switch. */
  relayEnabled: boolean;
  token: string;
  signedIn: boolean;
}): BridgeTransport {
  if (s.faceBackend && s.mode === "odoo") return s.relayEnabled && s.signedIn ? "relay" : "off";
  return s.localEnabled && s.token ? "websocket" : "off";
}

/** Mount once (in App). Starts/stops the bridge as the Beta setting changes. */
export function useMcpBridge() {
  const enabled = useSchematicStore((s) => s.mcpBridgeEnabled);
  const token = useSchematicStore((s) => s.mcpBridgeToken);
  const port = useSchematicStore((s) => s.mcpBridgePort);
  const mode = useSchematicStore((s) => s.mcpBridgeMode);
  const relayEnabled = useSchematicStore((s) => s.mcpRelayEnabled);
  const uid = useFaceSession((s) => s.user?.uid ?? null);
  const transport = bridgeTransport({
    faceBackend: FACE_BACKEND,
    mode,
    localEnabled: enabled,
    relayEnabled,
    token,
    signedIn: uid !== null,
  });
  useEffect(() => {
    // A sign-out stops the Odoo way; another user signing in starts it afresh for them.
    if (transport === "relay") relayBridge.start();
    else if (transport === "websocket") mcpBridge.start(token, port);
    return () => {
      mcpBridge.stop();
      relayBridge.stop();
    };
  }, [transport, token, port, uid]);
}
