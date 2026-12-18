/**
 * Shared wire protocol for the EasySchematic MCP bridge (Beta).
 *
 * This is the single source of truth for the messages exchanged between:
 *   - the standalone MCP server (`mcp-server/`, a Node process Claude attaches to), and
 *   - the in-app bridge (`src/mcpBridge.ts`, a WebSocket client inside the running editor).
 *
 * It MUST stay dependency-free (no imports from the rest of `src/`) so the server's
 * own TypeScript build can include this exact file without pulling in the app. Keep it
 * to plain types + constants.
 */

/** Default localhost port the MCP server listens on and the app dials. Both sides
 *  share this constant; either may override it (server via env, app via the setting). */
export const DEFAULT_BRIDGE_PORT = 8765;

/** Bumped when the message shapes change incompatibly, so a mismatched server/app pair
 *  refuses to pair instead of misbehaving. */
export const PROTOCOL_VERSION = 1;

/** The bridge tools: the eight Ship-1 "working core" tools, the two Ship-2
 *  "editing & layout" tools (move_device, delete_connection), the two Ship-3
 *  "batch" tools (add_devices, connect_devices_batch), the two Ship-4
 *  "rooms" tools (create_room, place_device_in_room), the Ship-5
 *  "annotations" tool (add_note), the three Ship-6 "slots / modular chassis"
 *  tools (list_slot_cards, install_card, remove_card), and the four Ship-7
 *  "racks / rack elevation" tools (list_racks, create_rack, place_device_in_rack,
 *  remove_device_from_rack), the two Ship-8 "notes" tools (update_note,
 *  delete_note — get_schematic also now reports rooms + notes), the two Ship-9
 *  "batch structural" tools (install_card_batch, place_device_in_rack_batch), and the
 *  Ship-10 "floorplan" tools (list_floorplans … delete_floorplan_note) that fill a scaled
 *  plan drawing: symbol groups, device symbols, the legend box, the drawing block with
 *  its revision table, and free text notes. */
export type CommandType =
  | "get_schematic"
  | "list_devices"
  | "get_device"
  | "search_templates"
  | "add_device"
  | "set_device_property"
  | "connect_devices"
  | "delete_device"
  | "move_device"
  | "delete_connection"
  | "add_devices"
  | "connect_devices_batch"
  | "create_room"
  | "place_device_in_room"
  | "add_note"
  | "list_slot_cards"
  | "install_card"
  | "remove_card"
  | "list_racks"
  | "create_rack"
  | "place_device_in_rack"
  | "remove_device_from_rack"
  | "update_note"
  | "delete_note"
  | "install_card_batch"
  | "place_device_in_rack_batch"
  | "list_floorplans"
  | "create_floorplan"
  | "update_floorplan"
  | "add_floorplan_group"
  | "update_floorplan_group"
  | "place_floorplan_symbols"
  | "update_floorplan_symbol"
  | "remove_floorplan_symbol"
  | "set_floorplan_legend"
  | "set_floorplan_drawing_block"
  | "add_floorplan_revision"
  | "add_floorplan_notes"
  | "update_floorplan_note"
  | "delete_floorplan_note"
  | "add_floorplan_structures"
  | "update_floorplan_structure"
  | "remove_floorplan_structure"
  | "add_floorplan_cables"
  | "update_floorplan_cable"
  | "remove_floorplan_cable"
  | "set_floorplan_storey"
  | "set_floorplan_riser"
  | "remove_floorplan_riser"
  | "detect_floorplan_rooms"
  | "set_floorplan_room"
  | "remove_floorplan_room"
  | "floorplan_rooms_to_schematic"
  | "set_floorplan_masks"
  | "set_floorplan_coverage"
  | "remove_floorplan_coverage"
  | "set_floorplan_display"
  | "remove_floorplan_display"
  | "list_floorplan_lines"
  | "sync_floorplan_lines"
  | "update_floorplan_line"
  | "speaker_load_report"
  // FACE: the Simulationsplan in figures (SPEC-lautsprecher-pegel.md)
  | "get_floorplan_simulation"
  // FACE: plan symbols (SPEC-plansymbole-elektro.md)
  | "search_plan_symbols"
  // FACE: drawings stored on Odoo projects (SPEC-cloud-bridge.md)
  | "get_editor_status"
  | "open_odoo_drawing"
  | "save_odoo_drawing"
  | "new_odoo_drawing"
  // FACE: layout (SPEC-schaltplan-layout.md)
  | "check_layout"
  | "add_rack_to_room"
  | "arrange_room"
  | "fit_room"
  | "arrange_rooms"
  | "route_connections"
  | "rename_room"
  | "dissolve_room"
  | "render_schematic"
  | "choose_port_sides"
  | "set_connection_path"
  | "renumber_ports"
  | "straighten_lines"
  // FACE: device templates (SPEC-device-template.md)
  | "get_device_template"
  | "create_device_template"
  | "update_device_template"
  | "update_devices_from_template"
  // FACE: Verteiler pages (SPEC-verteiler-mcp.md)
  | "list_verteiler"
  | "create_verteiler"
  | "update_verteiler"
  | "add_verteiler_elements"
  | "update_verteiler_element"
  | "remove_verteiler_element"
  | "clear_verteiler";

/** Max items accepted by a single batch tool call (input arrives over the bridge,
 *  so it is capped). The mcp-server tool schemas mirror this as `maxItems`. */
export const MAX_BATCH_ITEMS = 100;

/** Which two-sided face of a port to wire. Required only for bidirectional ports
 *  (`in`/`out`) and passthrough ports (`rear`/`front`); ignored for plain ports. */
export type PortFace = "in" | "out" | "rear" | "front";

/** The rack enclosure types, mirroring `RackType` in `src/types.ts`. Kept here as the
 *  single source the bridge validates against (create_rack); the server tool schema
 *  mirrors the same five values. */
export const RACK_TYPES = ["floor-19", "wall-mount", "desktop", "open-2post", "open-4post"] as const;

/** Symbol shapes a floorplan group may use, mirroring `FloorplanSymbolShape` in `src/types.ts`. */
export const FLOORPLAN_SHAPES = ["circle", "square", "triangle", "diamond", "projector", "rack", "display", "camera"] as const;

// ── Device templates (SPEC-odoo-device-library.md) ─────────────────
// The central library in Odoo checks every template against these lists, in the editor and
// in the backend. The backend cannot import the app's tables, so they are repeated here;
// src/__tests__/templateValidation.test.ts keeps them equal.

/** Every `SignalType` in `src/types.ts`. A test keeps it equal to `DEFAULT_SIGNAL_COLORS`. */
export const SIGNAL_TYPES_WIRE = [
  "sdi", "hdmi", "ndi", "dante", "avb", "analog-audio", "speaker-level", "bluetooth", "digilink",
  "aes", "dmx", "madi", "usb", "ethernet", "fiber", "displayport", "hdbaset", "srt", "genlock",
  "gpio", "contact-closure", "rs422", "rs485", "serial", "thunderbolt", "composite",
  "component-video", "s-video", "vga", "dvi", "power", "power-l1", "power-l2", "power-l3",
  "power-neutral", "power-ground", "midi", "tally", "spdif", "adat", "ultranet", "aes50",
  "stageconnect", "wordclock", "aes67", "ydif", "rf", "st2110", "artnet", "sacn", "ir", "timecode",
  "gigaace", "dx5", "slink", "soundgrid", "fibreace", "dsnake", "dxlink", "gps", "dars", "rtmp",
  "rtsp", "mpeg-ts", "ebus", "control-voltage", "extron-exp", "pots", "blu-link", "cresnet",
  "dali", "knx", "fibra", "jeweller", "bus-2", "com2bus", "bus-1", "dss2", "nlight", "dcp", "sensor",
  "custom",
] as const;

/** Every `ConnectorType` in `src/types.ts`. A test keeps it equal to `CONNECTOR_TO_CABLE`. */
export const CONNECTOR_TYPES_WIRE = [
  "bnc", "hdmi", "displayport", "vga", "xlr-3", "xlr-4", "xlr-5", "trs-quarter", "ts-quarter",
  "trs-eighth", "combo-xlr-trs", "rj45", "ethercon", "sfp", "lc", "sc", "st", "usb-a", "usb-b",
  "usb-c", "usb-mini", "trs-2.5mm", "db7w2", "db9", "db15", "db25", "din-5", "mini-din-4",
  "mini-din-7", "mini-din-8", "phoenix", "terminal-block", "powercon", "edison", "iec", "iec-c5",
  "iec-c7", "iec-c15", "iec-c20", "schuko", "french-power", "europlug", "uk-power", "speakon",
  "socapex", "multipin", "rca", "rj11", "rj12", "toslink", "barrel", "d-tap", "v-mount",
  "f-connector", "banana", "binding-post", "binding-post-banana", "dvi", "mini-hdmi", "micro-hdmi",
  "mini-displayport", "mini-xlr", "opticalcon", "l5-20", "l6-20", "l6-30", "l21-30", "cam-lok",
  "powercon-true1", "qsfp", "qsfp28", "mpo", "wireless", "usb-micro", "reverse-tnc", "sma", "db37",
  "digilink", "pcie-6pin", "lemo-2pin", "lemo-4pin", "lemo-5pin", "kycon-4pin", "solder-cup",
  "punch-down-110", "punch-down-66", "krone-idc", "d-hole-insert", "hd-bnc", "qsfp-dd", "sc32",
  "pa-com-8", "cee17-16a-1p-230v", "cee17-32a-1p-230v", "cee17-63a-1p-230v", "cee17-125a-1p-230v",
  "cee17-16a-3p-400v", "cee17-32a-3p-400v", "cee17-63a-3p-400v", "cee17-125a-3p-400v", "none", "other",
] as const;

/** Every `PortDirection` in `src/types.ts`. */
export const PORT_DIRECTIONS_WIRE = ["input", "output", "bidirectional", "passthrough"] as const;

/** Largest template, as UTF-8 JSON, the central library stores. The biggest bundled one is ~25 KB. */
export const MAX_TEMPLATE_BYTES = 256 * 1024;

/** Most ports one template may carry (the largest bundled one has a few hundred). */
export const MAX_TEMPLATE_PORTS = 1024;

/** Every device type with a category (`DEVICE_TYPE_TO_CATEGORY` in src/deviceTypeCategories.ts). Claude may
  *  only create templates of these; the device editor allows free text. A test keeps the list equal. */
export const DEVICE_TYPES_WIRE = [
  "camera", "ptz-camera", "camera-ccu", "graphics", "computer", "media-player",
  "pattern-generator", "mouse", "keyboard", "video-bar", "touch-screen", "screen", "switcher",
  "router", "converter", "scaler", "adapter", "frame-sync", "multiviewer", "capture-card",
  "chromakey", "da", "video-wall-controller", "monitor", "tv", "projector", "recorder",
  "audio-mixer", "audio-embedder", "audio-interface", "interface", "audio-dsp", "equalizer",
  "synthesizer", "stage-box", "audio-splitter", "wireless-mic-receiver", "speaker", "amplifier",
  "headphone-amplifier", "monitor-controller", "personal-monitor", "ndi-encoder", "ndi-decoder",
  "network-switch", "streaming-encoder", "av-over-ip", "kvm-extender", "usb-extender",
  "hdbaset-extender", "wireless-video", "intercom", "led-processor", "led-cabinet", "media-server",
  "lighting-console", "moving-light", "led-fixture", "dmx-splitter", "dmx-node",
  "control-processor", "gateway", "tally-system", "ptz-controller", "sync-generator",
  "timecode-generator", "midi-device", "control-expansion", "cable-accessory", "wired-mic",
  "iem-transmitter", "change-over", "expansion-card", "fiber-transmitter", "company-switch",
  "frame", "power-distribution", "patch-panel", "wall-plate", "presentation-system",
  "wireless-presentation", "cloud-service", "codec", "expansion-chassis", "power-mixer",
  "hdmi-splitter", "network-router", "nas", "external-storage", "storage-media",
  "lighting-processor", "lighting-relay", "network-wifi", "access-point", "intercom-transceiver",
  "controller", "button-panel", "dock", "studio-monitor", "video-scope", "audio-meter",
  "assistive-listening", "battery", "commentary-box", "phone-hybrid", "interpreter-desk",
  "table-box", "antenna", "antenna-distribution", "conference-system", "di-box", "display",
  "charging-station", "audio-bar", "mtr-pc", "touch-controller", "occupancy-sensor",
  "knx-power-supply", "knx-ip-router", "knx-ip-interface", "knx-actuator", "knx-dimmer",
  "knx-blind-actuator", "knx-sensor", "knx-dali-gateway", "dali-power-supply", "dali-gateway",
  "dali-driver", "dali-sensor", "alarm-panel", "alarm-expander", "alarm-keypad",
  "alarm-transmitter", "radio-extender", "motion-detector", "opening-detector",
  "glass-break-detector", "smoke-detector", "water-leak-detector", "siren-indoor", "siren-outdoor",
  "transponder-reader", "heat-detector", "panic-button", "alarm-power-supply", "alarm-distributor",
  "ip-camera", "nvr", "siren", "door-strike", "magnetic-sensor", "v-lock", "turret-camera",
  "pir-sensor", "keypad", "dry-contact", "bus-power-supply", "24vdc-power-supply",
  "dali-power-supply-and-line-break", "ups", "hard-drive", "rf-to-ethernet-integrator",
  "subwoofer", "hdmi-extender", "audio-over-cat-extender", "audio-matrix", "streaming-decoder",
  "streaming-transceiver", "video-transceiver", "avoip-encoder", "avoip-decoder",
  "conferencing-bridge", "digital-signage-player", "power-supply", "fog-machine", "camera-tracker", "wireless-dmx",
  "terminal-block",
] as const;

/** `SpeakerLoadProfile` in src/types.ts. */
export const SPEAKER_PROFILES_WIRE = ["FR", "LF", "MF", "HF", "SW"] as const;

// ---------------------------------------------------------------------------
// App -> server: handshake. The app proves it is the real editor (token) and the
// server validates token + Origin before accepting any commands.
// ---------------------------------------------------------------------------
export interface HelloMessage {
  type: "hello";
  /** Pairing token the user copied from the server into the app's Preferences. */
  token: string;
  protocolVersion: number;
  /** Stable id for this browser tab, so the server can report which tab is bound. */
  clientId: string;
  /** Human-friendly name of the open schematic, surfaced to Claude. */
  schematicName?: string;
}

/** Server -> app: result of the handshake. */
export interface HelloAck {
  type: "hello_ack";
  ok: boolean;
  /** When ok=false, why pairing was refused (bad token, version mismatch, etc.). */
  reason?: string;
}

/** Server -> app: a tool invocation to run against the store. */
export interface CommandMessage {
  type: "command";
  requestId: string;
  command: CommandType;
  params: Record<string, unknown>;
}

/** App -> server: the correlated result of a CommandMessage. */
export interface ResponseMessage {
  type: "response";
  requestId: string;
  ok: boolean;
  result?: unknown;
  error?: string;
}

/** Server -> app: sent when this tab is being unbound because another tab claimed
 *  the connection, so the app can show an honest "disconnected" status. */
export interface SupersededMessage {
  type: "superseded";
  reason: string;
}

/** Messages the app may send to the server. */
export type BridgeClientMessage = HelloMessage | ResponseMessage;
/** Messages the server may send to the app. */
export type BridgeServerMessage = HelloAck | CommandMessage | SupersededMessage;

// ---------------------------------------------------------------------------
// Tool parameter shapes (documented contract; validated on both ends).
// ---------------------------------------------------------------------------
export interface AddDeviceParams {
  /** Template identity to instantiate — get one from `search_templates`. */
  templateId: string;
  /** Optional custom label; defaults to the template's name. */
  label?: string;
  /** Canvas position; defaults to a free spot near origin when omitted. */
  x?: number;
  y?: number;
}

export interface SetDevicePropertyParams {
  nodeId: string;
  /** Only keys in SAFE_DEVICE_FIELDS are applied; anything else is rejected. */
  properties: Record<string, string | number | boolean>;
}

export interface ConnectDevicesParams {
  sourceNodeId: string;
  sourcePortId: string;
  sourceFace?: PortFace;
  targetNodeId: string;
  targetPortId: string;
  targetFace?: PortFace;
}

export interface GetDeviceParams {
  nodeId: string;
}

/** get_device_template. create_ and update_device_template take the template fields of
 *  SPEC-device-template.md, checked by parseTemplateInput (src/mcp/templateValidation.ts). */
export interface GetDeviceTemplateParams {
  templateId: string;
}

export interface SearchTemplatesParams {
  query: string;
  limit?: number;
}

export interface DeleteDeviceParams {
  nodeId: string;
}

export interface MoveDeviceParams {
  nodeId: string;
  /** New position in the SAME coordinate space get_device/get_schematic report for
   *  this device: canvas coordinates for a top-level device, or coordinates relative
   *  to its room/rack when the device has a parentId. Does not change containment. */
  x: number;
  y: number;
}

export interface DeleteConnectionParams {
  /** The connection (edge) id from get_schematic / connect_devices. */
  connectionId: string;
}

export interface AddDevicesParams {
  /** Devices to add in one call; each is added independently (best-effort). */
  devices: AddDeviceParams[];
}

export interface ConnectDevicesBatchParams {
  /** Connections to make in one call; each is attempted independently in array
   *  order (best-effort), so an earlier connection can affect a later one. */
  connections: ConnectDevicesParams[];
}

export interface CreateRoomParams {
  /** The room's name, shown on the canvas. */
  label: string;
  /** Room top-left position in canvas coordinates. */
  x: number;
  y: number;
  /** Optional room size; both are required together when given. Defaults to
   *  400x300. Minimums mirror the editor: width >= 200, height >= 150. */
  width?: number;
  height?: number;
  /** FACE: create the room inside this room (a location's sub-area or rack box); x/y are
   *  then relative to that room's top-left. Refused if it does not fit inside. */
  parentRoomId?: string;
}

export interface PlaceDeviceInRoomParams {
  /** The device to place inside the room. */
  deviceId: string;
  /** The target room (container) id from get_schematic / create_room. */
  roomId: string;
  /** Position relative to the room's top-left corner; defaults to (16,16). The
   *  device's center must land inside the room or the call fails (nothing changes). */
  x?: number;
  y?: number;
}

export interface AddNoteParams {
  /** Plain text for the note card. It is HTML-escaped on the way in (the note
   *  renders as HTML), so it always shows literally; newlines become line breaks. */
  text: string;
  /** Note top-left position in canvas coordinates. */
  x: number;
  y: number;
}

export interface ListSlotCardsParams {
  /** The modular device (chassis) whose slot you want cards for. */
  deviceId: string;
  /** A slot id from get_device's `slots`. */
  slotId: string;
}

export interface InstallCardParams {
  /** The modular device (chassis) to install the card into. */
  deviceId: string;
  /** The (empty) slot's id, from get_device's `slots`. */
  slotId: string;
  /** A card templateId from list_slot_cards. Its slot family must match the slot's. */
  cardTemplateId: string;
}

export interface RemoveCardParams {
  /** The modular device (chassis) to remove a card from. */
  deviceId: string;
  /** The (filled) slot's id, from get_device's `slots`. */
  slotId: string;
}

export interface CreateRackParams {
  /** Display name for the rack. Defaults to "Rack". */
  label?: string;
  /** Rack height in rack units. Clamped to the editor's range [2, 60]. Default 42. */
  heightU?: number;
  /** One of RACK_TYPES. Default "floor-19". */
  rackType?: string;
  /** Rack depth in mm. Clamped to the editor's range [100, 2000]. Default 600. */
  depthMm?: number;
  /** Target rack-elevation page id (from list_racks). When omitted, a new rack page
   *  is created and the rack is added to it. */
  pageId?: string;
  /** Name for the new rack page, used only when `pageId` is omitted. Default
   *  "Rack Elevation". */
  pageLabel?: string;
}

export interface PlaceDeviceInRackParams {
  /** The device (from get_schematic) to mount in the rack. */
  deviceId: string;
  /** The target rack's id, from list_racks. Its page is derived from this id. */
  rackId: string;
  /** Bottom U position (1-based, counted from the bottom). The device's height in U
   *  is inferred from its dimensions; the call fails if the span is occupied or out of
   *  the rack's bounds. */
  uPosition: number;
  /** Which face to mount on; defaults to "front". "rear" is rejected on 2-post racks. */
  face?: "front" | "rear";
}

export interface RemoveDeviceFromRackParams {
  /** The placement id to remove, from list_racks. The device itself stays on the
   *  schematic — only its rack placement is removed. */
  placementId: string;
}

export interface UpdateNoteParams {
  /** The note id, from get_schematic's `notes`. */
  noteId: string;
  /** New plain text for the note. HTML-escaped on the way in (the note renders as
   *  HTML), so it always shows literally; newlines become line breaks. Replaces the
   *  note's content (a note with rich editor formatting becomes plain text). */
  text: string;
}

export interface DeleteNoteParams {
  /** The note id to delete, from get_schematic's `notes`. */
  noteId: string;
}

export interface InstallCardBatchParams {
  /** Cards to install in one call; each is attempted independently in array order
   *  (best-effort). Order matters: installing a card that itself adds sub-slots can make
   *  a later install into one of those sub-slots valid, and two installs targeting the
   *  same slot leave only the first applied (the second fails — the slot is now filled). */
  installs: InstallCardParams[];
}

export interface PlaceDeviceInRackBatchParams {
  /** Placements to make in one call; each is attempted independently in array order
   *  (best-effort), so an earlier placement can affect a later one (it consumes the U
   *  span / half-rack side, and a device already placed by an earlier item is rejected
   *  by a later one). */
  placements: PlaceDeviceInRackParams[];
}

// ── Floorplan tools (Ship 10) ─────────────────────────────────────────
// Positions on a floorplan are REAL-WORLD METRES measured from the top-left corner of the
// sheet's drawing area (inside the printed border), x to the right, y down. The page's
// drawing scale converts them to paper — so a symbol stays where the loudspeaker hangs
// even if the planner later changes the scale. Paper-mm placement of the boxes (legend,
// drawing block) is left to the editor, where the planner drags them.

export interface FloorplanPageRef {
  /** The floorplan page id from list_floorplans / create_floorplan. */
  pageId: string;
}

/** Where a symbol's label sits relative to its symbol (compass positions). */
export const FLOORPLAN_LABEL_POSITIONS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;

export interface CreateFloorplanParams {
  /** Optional heading preset — a plan has no fixed type (SPEC-plan-gewerke.md).
   *  "loudspeaker": Beschallungsplan headings, every group numbers per amplifier line.
   *  "wifi": Wi-Fi headings, heatmap on. Default "generic". */
  kind?: "generic" | "loudspeaker" | "wifi";
  /** Tab name and default drawing title, e.g. "Ground floor". Default "Floorplan N". */
  label?: string;
  /** Paper id as in the editor ("iso-a1", "iso-a0", "iso-a3", "letter", …). Default "iso-a1". */
  paperId?: string;
  orientation?: "landscape" | "portrait";
  /** Drawing scale denominator: 50 means 1:50. Default 50. */
  scaleDenominator?: number;
}

export interface UpdateFloorplanParams extends FloorplanPageRef {
  /** Apply a heading preset (see CreateFloorplanParams.kind); headings a person typed stay. */
  kind?: "generic" | "loudspeaker" | "wifi";
  /** Label template: {{line}}, {{n}}, {{group}}, {{device}}. Empty string → "{{line}}.{{n}}". */
  labelTemplate?: string;
  label?: string;
  paperId?: string;
  orientation?: "landscape" | "portrait";
  /** Changing the scale re-fits the underlay so the building keeps its real size. */
  scaleDenominator?: number;
}

export interface FloorplanGroupSpec {
  /** Legend headline, e.g. "Ceiling speakers". */
  label: string;
  /** #rrggbb. Defaults cycle through the editor's legend palette. */
  color?: string;
  /** One of FLOORPLAN_SHAPES. Default "circle". */
  shape?: string;
  /** Legend sub-line, e.g. "Bose DM6SE black | cable 2×2.5 mm²". */
  description?: string;
  /** Mounting note printed under the group's legend row. Defaults to the template's
   *  installNotes when templateId is given. Empty string removes it. */
  installNote?: string;
  /** Seed for auto-numbering: "1.1" numbers 1.1, 1.2 …; "SB." numbers SB.1, SB.2 …; "AP" numbers AP1, AP2 … */
  labelPrefix?: string;
  /** "line": per amplifier line (4.1, 4.2 …); "sequence": on from the group's last number.
   *  Default from the template: speakers "line", access points "sequence" with prefix "AP". */
  numbering?: "sequence" | "line";
  /** Device template this group stands for; devices of that template land in it. */
  templateId?: string;
  /** Caption next to the group's product image in the legend, e.g. "DM6SE". */
  imageCaption?: string;
  /** Remote product image (https URL). Defaults to the template's image when templateId
   *  is given; the Odoo product image can be passed here later. */
  imageUrl?: string;
  /** One or two characters drawn inside every symbol of the group, e.g. "S". */
  glyph?: string;
  /** Direction new symbols of this group face, in degrees clockwise. */
  rotationDeg?: number;
  /** Outline around the symbol body, #rrggbb. */
  outlineColor?: string;
  /** Outline thickness in paper mm; 0 = no outline. */
  outlineWidthMm?: number;
  /** Draw the group's symbols as the devices' own outlines at the plan's scale. A device
   *  without dimensions keeps the pictogram. */
  trueSize?: boolean;
  /** Sides seen from above: "depth" = width × depth (default), "height" = width × height
   *  (a device lying flat in the ceiling). */
  footprint?: "depth" | "height";
  /** Hide the group from the legend box. */
  hiddenInLegend?: boolean;
  /** Switch the group off as a layer: off the sheet, out of the export and the legend. */
  hidden?: boolean;
  /** Plan symbol from a library, by id (search_plan_symbols): a BHE id ("9-1-kameras/fix-dome")
   *  or an EN 60617-11 id ("qet:11-13-steckdosen/en-60617-11-13-04"). Empty string removes it. */
  symbolLibraryId?: string;
  /** "#ffffff" puts the library symbol on a white background, the only fill a norm symbol
   *  takes (SPEC-plansymbole-je-symbol.md §2). Empty string removes it. */
  symbolFill?: string;
}

export interface SearchPlanSymbolsParams {
  query: string;
  /** Only one library. Default both. */
  library?: "bhe" | "qet";
  /** At most this many hits, 1–80. Default 20. */
  limit?: number;
}

export interface AddFloorplanGroupParams extends FloorplanPageRef, FloorplanGroupSpec {}

export interface UpdateFloorplanGroupParams extends FloorplanPageRef, Partial<FloorplanGroupSpec> {
  groupId: string;
  /** Also turn the group's symbols already on the plan to the group's rotationDeg. */
  turnPlacedSymbols?: boolean;
}

export interface FloorplanSymbolSpec {
  /** The group (legend row) the symbol belongs to. */
  groupId: string;
  /** Schematic device this symbol stands for (from get_schematic). Every symbol Claude places
   *  stands for a device on the schematic (asked for 01.12.2026): pass deviceId for one that
   *  exists, or templateId to have the device added to the schematic with the symbol. With
   *  neither, the group's templateId is used; a group without one refuses the symbol. */
  deviceId?: string;
  /** Device template to add to the schematic for this symbol when there is no deviceId. */
  templateId?: string;
  /** Label of the device added from templateId (default: the template's, numbered by the schematic). */
  deviceLabel?: string;
  /** Real-world position in metres from the drawing area's top-left corner. */
  xM: number;
  yM: number;
  /** Symbol number, e.g. "4.1". Omit to number automatically (see lineNo). */
  label?: string;
  /** Amplifier line / circuit ("4", "SB"). With a line the symbol is numbered line.n from the
   *  page's label template, n continuing that line; without one, on a generic plan, the
   *  group's own numbering continues. */
  lineNo?: string;
  /** Speaker number within the line; omit to take the next free one. */
  seq?: number;
  /** Where the label sits around the symbol; default east. */
  labelPosition?: (typeof FLOORPLAN_LABEL_POSITIONS)[number];
  /** Clockwise label rotation in degrees. */
  labelRotationDeg?: number;
  /** Which way the symbol faces: clockwise degrees, 0 = to the right of the sheet. A camera,
   *  projector or display points this way. Omit to take the group's direction. */
  rotationDeg?: number;
  notes?: string;
  /** The symbol's own plan symbol when its group holds several ("Elektro"); refused in a
   *  group with a templateId (SPEC-plansymbole-je-symbol.md §1). */
  symbolLibraryId?: string;
}

export interface PlaceFloorplanSymbolsParams extends FloorplanPageRef {
  /** Symbols to place, applied in array order (best-effort, per-item results). */
  symbols: FloorplanSymbolSpec[];
}

export interface UpdateFloorplanSymbolParams extends FloorplanPageRef {
  symbolId: string;
  groupId?: string;
  deviceId?: string | null;
  xM?: number;
  yM?: number;
  label?: string;
  /** Changing lineNo or seq rebuilds the label from the page's template unless label is passed too. */
  lineNo?: string | null;
  seq?: number;
  labelPosition?: (typeof FLOORPLAN_LABEL_POSITIONS)[number];
  labelRotationDeg?: number;
  /** Which way the symbol faces: clockwise degrees, 0 = to the right of the sheet. */
  rotationDeg?: number;
  notes?: string;
  /** Its own plan symbol; null or "" draws its group's again. */
  symbolLibraryId?: string | null;
}

export interface RemoveFloorplanSymbolParams extends FloorplanPageRef {
  symbolId: string;
}

export interface SetFloorplanLegendParams extends FloorplanPageRef {
  visible?: boolean;
  /** Print the line table (line → amplifier channel, quantity, load). Default: on for loudspeaker plans. */
  showLines?: boolean;
  /** List beams and trusses (one row per truss type and for beams, with total length). Default on when the plan has some. */
  showStructures?: boolean;
  /** Heading of the line table, e.g. "LINIEN / ENDSTUFENKANÄLE". */
  linesTitle?: string;
  /** Box headline, e.g. "BESCHALLUNG – LEGENDE & MONTAGE". */
  title?: string;
  /** Heading above the free-text notes, e.g. "MONTAGEHINWEISE". */
  notesTitle?: string;
  /** Installation notes, one entry per printed line. Replaces the existing list. */
  notes?: string[];
  showImages?: boolean;
  onlyUsedGroups?: boolean;
}

export interface FloorplanRevisionSpec {
  /** Revision index ("A", "B", "01"). Omit to continue the sequence. */
  index?: string;
  /** Issue date as printed, e.g. "04.09.26". Omit for today. */
  date?: string;
  description: string;
  /** Drawn by (initials). */
  author?: string;
  /** Checked by (initials). */
  checkedBy?: string;
}

export interface FloorplanDrawingFieldSpec {
  label: string;
  /** Text or a `{{token}}`: showName, venue, designer, engineer, date, drawingTitle,
   *  company, revision (project title block) · scale, sheetSize, pageLabel, projectName (page). */
  value: string;
  /** Span both columns (for a client address). */
  wide?: boolean;
}

export interface SetFloorplanDrawingBlockParams extends FloorplanPageRef {
  visible?: boolean;
  /** Drawing title, e.g. "Erdgeschoss". Tokens allowed. */
  title?: string;
  subtitle?: string;
  /** Replaces the field grid. */
  fields?: FloorplanDrawingFieldSpec[];
  /** Replaces the revision table (oldest first). Use add_floorplan_revision to append. */
  revisions?: FloorplanRevisionSpec[];
  /** Column headers: index, date, description, author, checked. */
  revisionHeaders?: [string, string, string, string, string];
  /** Small print above the title (site-verification clause etc.). */
  disclaimer?: string;
  showLogo?: boolean;
  showNorthArrow?: boolean;
  /** Clockwise degrees; 0 = north is up the sheet. */
  northRotationDeg?: number;
}

export interface AddFloorplanRevisionParams extends FloorplanPageRef, FloorplanRevisionSpec {}

export interface FloorplanNoteSpec {
  text: string;
  /** Real-world position of the note's top-left corner, in metres from the drawing area's corner. */
  xM: number;
  yM: number;
  /** Wrap width in paper mm. Default 60. */
  widthMm?: number;
  /** Cap height in paper mm. Default 2.8. */
  fontSizeMm?: number;
  /** White box with hairline border behind the text. Default true. */
  boxed?: boolean;
  /** #rrggbb text color. */
  color?: string;
}

/** A beam or a truss (asked for 01.12.2026). Drawn at its real width along a run of points. */
export interface FloorplanStructureSpec {
  kind: "beam" | "truss";
  /** The run's centre line, real-world metres from the drawing area's top-left corner. At least two points. */
  points: { xM: number; yM: number }[];
  /** Truss system: F32, F33, F34 (290 mm), F23, F24 (220 mm), F44 (400 mm). Default F34. Trusses only. */
  trussType?: string;
  /** Real width in mm; a truss takes it from its type unless given. A beam defaults to 240. */
  widthMm?: number;
  /** Underside height above the floor in metres, written next to it as "UK 4,50 m". */
  heightM?: number;
  label?: string;
  /** Symbol group (layer) it switches off with. */
  groupId?: string;
  /** #rrggbb line colour. */
  color?: string;
  /** Edge line weight on paper, mm (0.1–2). */
  lineWidthMm?: number;
  lineStyle?: "solid" | "dashed";
  /** #rrggbb fill between the edges; null removes it. */
  fillColor?: string | null;
  fillOpacity?: number;
  showCaption?: boolean;
  captionType?: boolean;
  captionLength?: boolean;
  captionHeight?: boolean;
  captionSide?: "above" | "below";
  captionSizeMm?: number;
}

export interface AddFloorplanStructuresParams extends FloorplanPageRef {
  structures: FloorplanStructureSpec[];
}

export interface UpdateFloorplanStructureParams extends FloorplanPageRef, Partial<FloorplanStructureSpec> {
  structureId: string;
  hidden?: boolean;
}

export interface RemoveFloorplanStructureParams extends FloorplanPageRef {
  structureId: string;
}

/** A cable drawn on a floor plan, or a duct / tray cables run along (SPEC-grundriss-kabel.md). */
export interface FloorplanCableSpec {
  /** "cable" (default), or "duct" / "tray" for a run cables lie in. */
  kind?: "cable" | "duct" | "tray";
  /** The course, real-world metres from the drawing area's top-left corner. May be left out
   *  for a cable when both fromSymbolId and toSymbolId are given: a straight line then. */
  points?: { xM: number; yM: number }[];
  /** How a cable is laid: ceiling (default), wall, floor, duct, tray. */
  laying?: "ceiling" | "wall" | "floor" | "duct" | "tray";
  /** Height above the floor in metres: for duct and tray, and for a cable laid in one. */
  heightM?: number;
  /** Symbols the ends hang on; the end then sits on the symbol and follows it. */
  fromSymbolId?: string;
  toSymbolId?: string;
  /** Riser points the ends sit on: the cable goes on from there on another storey. */
  fromRiserId?: string;
  toRiserId?: string;
  /** An end that leaves the plan ("UV EG", "→ OG") and the metres it still runs there. */
  fromText?: string;
  fromExtraM?: number;
  toText?: string;
  toExtraM?: number;
  /** What the cable is: an outgoing cable of a Verteiler page … */
  abgang?: { pageId: string; abgangId: string };
  /** … or a connection of the schematic (edge id). Number, type and colour come from there. */
  connectionId?: string;
  /** Only without a reference: own type and number. */
  type?: string;
  number?: string;
  /** Extra metres by hand (loop, spare). */
  extraM?: number;
  /** Duct / tray: real width in mm and a name. */
  widthMm?: number;
  label?: string;
}

export interface AddFloorplanCablesParams extends FloorplanPageRef {
  cables: FloorplanCableSpec[];
}

export interface UpdateFloorplanCableParams extends FloorplanPageRef, Partial<FloorplanCableSpec> {
  /** Id of a cable, duct or tray from list_floorplans / add_floorplan_cables. */
  cableId: string;
  /** true removes the reference (abgang / connectionId). */
  clearReference?: boolean;
}

/** Storey and heights of a plan (SPEC-geschoss-uebergaenge.md). */
export interface SetFloorplanStoreyParams extends FloorplanPageRef {
  /** 0 = ground floor, 1 = first floor, -1 = basement. null takes it off. */
  storey?: number | null;
  /** Clear room height of this plan in metres. null takes it off. */
  roomHeightM?: number | null;
  /** Thickness of a floor slab in metres, for the whole project (default 0.3). */
  slabM?: number;
}

/** A riser point: where cables change storey. Without riserId a new one is set. */
export interface SetFloorplanRiserParams extends FloorplanPageRef {
  riserId?: string;
  /** Where it stands on this plan, real-world metres from the drawing area's top-left corner. */
  xM?: number;
  yM?: number;
  name?: string;
  /** The storeys it reaches, lowest and highest. Default: one below to one above this plan. */
  fromStorey?: number;
  toStorey?: number;
}

export interface RemoveFloorplanRiserParams {
  riserId: string;
  /** Only off this plan; left out, the point goes from every plan. */
  pageId?: string;
}

/** A room on a floor plan (SPEC-raeume.md). Without roomId a new one is made. */
export interface SetFloorplanRoomParams extends FloorplanPageRef {
  roomId?: string;
  /** "0.03" — "" takes it off. */
  number?: string;
  name?: string;
  /** Clear room height in metres; null = the plan's room height applies. */
  heightM?: number | null;
  /** Outline, real-world metres from the drawing area's top-left corner, at least three points. */
  outline?: { xM: number; yM: number }[];
  /** true: looked at, right as it is — takes the check mark off. */
  checked?: boolean;
}

export interface RemoveFloorplanRoomParams extends FloorplanPageRef {
  roomId: string;
}

export interface RemoveFloorplanCableParams extends FloorplanPageRef {
  cableId: string;
}

export interface AddFloorplanNotesParams extends FloorplanPageRef {
  notes: FloorplanNoteSpec[];
}

export interface UpdateFloorplanNoteParams extends FloorplanPageRef, Partial<FloorplanNoteSpec> {
  noteId: string;
}

export interface DeleteFloorplanNoteParams extends FloorplanPageRef {
  noteId: string;
}

export interface FloorplanMaskSpec {
  /** Top-left corner and size in PAPER mm from the sheet's top-left corner — covers hide
   *  parts of the printed sheet (the architect's legend, title block), not building spots. */
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  /** Clockwise rotation about the cover's center, in degrees. An architect's title block is
   *  not always square to the sheet. */
  rotationDeg?: number;
  /** 0–1. Below 1 the cover fades what is under it instead of erasing it. */
  opacity?: number;
  /** A locked cover ignores drag and resize on the sheet. */
  locked?: boolean;
}

export interface SetFloorplanMasksParams extends FloorplanPageRef {
  /** Replaces every white cover on the page. Pass [] to remove them all. */
  masks: FloorplanMaskSpec[];
}

/** Shapes a coverage area can have, mirroring `CoverageShape` in `src/types.ts`. */
export const COVERAGE_SHAPES_WIRE = ["sector", "circle", "rect"] as const;
/** Levels of EN 62676-4 a camera's drawn reach can be judged at, mirroring `DoriLevel`. */
export const DORI_LEVELS_WIRE = ["detect", "observe", "recognise", "identify"] as const;

/** A camera's lens and sensor: with these the reach is computed, not typed. */
export interface FloorplanCoverageOpticsSpec {
  /** Sensor resolution in megapixels, as the datasheet states it (a 4K sensor is 8). */
  megapixels: number;
  /** Level the drawn reach should still deliver. Default "recognise" (125 px/m). */
  dori?: (typeof DORI_LEVELS_WIRE)[number];
  /** Sensor width ÷ height. Default 16:9. */
  aspectRatio?: number;
}

/**
 * Create or change one coverage area — what a camera sees, what a detector reaches.
 *
 * Which area: `coverageId` names one; `symbolId` means the area anchored to that symbol
 * (created when the symbol has none); neither creates a free-standing area at xM / yM.
 */
export interface SetFloorplanCoverageParams extends FloorplanPageRef {
  coverageId?: string;
  symbolId?: string;
  shape?: (typeof COVERAGE_SHAPES_WIRE)[number];
  /** Opening angle of a sector in degrees, 1–360 — a lens's horizontal field of view. */
  apertureDeg?: number;
  /** Reach in metres on site. Typing a reach removes the optics: the area is then as
   *  long as stated, not as long as the lens resolves. Not together with `optics`. */
  rangeM?: number;
  /** Width of a "rect" in metres. */
  widthM?: number;
  /** Where the area looks, in degrees clockwise, 0 = to the right of the sheet. On an area
   *  on a symbol this turns the symbol (the camera) so it looks there too, keeping offsetDeg. */
  rotationDeg?: number;
  /** Area on a symbol only: how far the area looks off the device's own direction — an
   *  off-axis lens. Default 0. */
  offsetDeg?: number;
  /** Camera optics; the reach then follows from megapixels, angle and DORI level. */
  optics?: FloorplanCoverageOpticsSpec;
  /** Position in metres, free-standing areas only — an anchored one follows its symbol. */
  xM?: number;
  yM?: number;
  /** Own caption; null returns to the device's number. */
  label?: string | null;
  hidden?: boolean;
}

export interface RemoveFloorplanCoverageParams extends FloorplanPageRef {
  coverageId: string;
}

/** Viewing tasks of AVIXA DISCAS: basic decision making or analytical. */
export const VIEWING_TASKS_WIRE = ["bdm", "adm"] as const;

/**
 * Give a display symbol its true size — it is then drawn as a bar of that width — and
 * judge from where it can be read. The display hangs where its symbol stands and faces
 * the way that is turned; move or turn the symbol to move or turn the display.
 */
export interface SetFloorplanDisplayParams extends FloorplanPageRef {
  symbolId: string;
  /** Picture diagonal in inches. Not together with widthM / heightM. */
  diagonalIn?: number;
  /** "16:9" (default), "16:10", "21:9", "4:3" or any "w:h". */
  aspect?: string;
  /** A video wall or an unusual format: the picture's size in metres, both together. */
  widthM?: number;
  heightM?: number;
  /** Lower edge of the picture above the floor, metres; null clears it. Needed for the
   *  closest seat. */
  lowerEdgeM?: number | null;
  /** Vertical pixel count (1080, 2160); null clears it. Needed for task "adm". */
  pixelsV?: number | null;
  model?: string | null;
  /** "bdm" = presentations and meetings (default), "adm" = detail work. */
  task?: (typeof VIEWING_TASKS_WIRE)[number];
  /** BDM: smallest character that must be read, percent of the picture height (default 3). */
  elementPct?: number;
  /** Eyes of a seated viewer above the floor, metres (default 1.2). */
  eyeHeightM?: number;
  /** Where people sit: a rectangle parallel to the display, starting nearM in front of
   *  it, depthM deep, widthM wide, offsetM to the side of its centre line. null removes it. */
  audience?: { nearM: number; depthM: number; widthM: number; offsetM?: number } | null;
  /** Colour the audience area by viewing quality (default true). */
  heatmap?: boolean;
}

export interface RemoveFloorplanDisplayParams extends FloorplanPageRef {
  symbolId: string;
}

// ── Amplifier lines & load (Ship 11) ─────────────────────────────────
// A line is an amplifier channel's circuit on the plan: the number printed on its
// speakers (4.1, 4.2 …), the schematic channel that feeds it and how the channel runs
// (Lo-Z / 70 V / 100 V). The load check follows the Bose PowerShareX Design Tool and
// is brand-neutral: speakers carry speakerLoad, amplifiers ampLoad on their templates.

/** How an amplifier channel drives its line, mirroring `SpeakerLineMode` in `src/types.ts`. */
export const SPEAKER_LINE_MODES_WIRE = ["lo-z", "70v", "100v"] as const;

export type ListFloorplanLinesParams = FloorplanPageRef;

export type SyncFloorplanLinesParams = FloorplanPageRef;

export interface UpdateFloorplanLineParams extends FloorplanPageRef {
  /** The line as printed ("4", "SB"). */
  lineNo: string;
  /** Rename the line; its symbols are relabelled. */
  newLineNo?: string;
  /** Amplifier device id (get_schematic) and the id or label of its speaker-level output
   *  port. Pass null for both to unwire the line. */
  ampDeviceId?: string | null;
  ampPort?: string | null;
  mode?: (typeof SPEAKER_LINE_MODES_WIRE)[number];
  /** Hi-Z tap per speaker in watts; null = each speaker's highest tap. */
  tapW?: number | null;
  /** Lo-Z: the channel is bridged with the other one of its pair (1+2, 3+4). */
  bridged?: boolean;
  /** Free text printed in the legend's line table, e.g. "Terrasse". null clears. */
  name?: string | null;
}

export interface SpeakerLoadReportParams {
  /** Optional: use this floorplan's line modes / taps; otherwise every channel is judged
   *  in Lo-Z (or the amplifier's only Hi-Z mode). */
  pageId?: string;
}

// ---------------------------------------------------------------------------
// Device-property whitelist. Each safe field maps to the store action that
// applies it correctly. Fields with port/edge/structural invariants are
// deliberately ABSENT and rejected (deferred to Ship 2), so the bridge can
// never corrupt a drawing through a blind merge.
// ---------------------------------------------------------------------------
export type SafeFieldKind = "label" | "shortName" | "patch";

// ---------------------------------------------------------------------------
// FACE: Odoo drawings. Careful by design — Claude may act while the user is not
// watching: unsaved content is only dropped with discardChanges, a newer stand in
// Odoo only overwritten with force, and both only when the user said so.
// ---------------------------------------------------------------------------
export interface OpenOdooDrawingParams {
  drawingId: number;
  discardChanges?: boolean;
}
export interface SaveOdooDrawingParams {
  force?: boolean;
}
export interface AddRackToRoomParams {
  /** The location (room) the rack stands in. */
  roomId: string;
  /** Rack name, e.g. "Wandschrank Technik". */
  name: string;
  /** Rack height in rack units. */
  heightU: number;
  /** One of RACK_TYPES. Default "floor-19". */
  rackType?: string;
  /** Position of the rack box inside the location; default top-left (16, 48). */
  x?: number;
  y?: number;
}

export interface ArrangeRoomParams {
  roomId: string;
  /** FACE: room for lines inside the room, px (16–160, on the grid); kept on the room. */
  margin?: number;
}

export interface ArrangeRoomsParams {
  /** Room ids in the wanted order (left to right, row by row); the rest follow. */
  order?: string[];
  /** FACE: gap between the locations, px (32–480, on the grid; default 96). */
  gap?: number;
}

export interface RouteConnectionsParams {
  /** Only these connections — their own waypoints are dropped so they are laid anew. Without
   *  ids, auto-routing is switched on and hand-laid connections keep their waypoints. */
  connectionIds?: string[];
  /** How long to wait for the new routes (ms, default 4000). */
  waitMs?: number;
}

export interface FitRoomParams {
  roomId: string;
  /** FACE: room for lines inside the room, px (16–160, on the grid); kept on the room. */
  margin?: number;
}

/** FACE: rename a room — e.g. a trade room ("Netzwerk") becomes its location ("Technik"). */
export interface RenameRoomParams {
  roomId: string;
  label: string;
}

/** FACE: remove a room's frame and keep its content where it is. */
export interface DissolveRoomParams {
  roomId: string;
}

/** FACE: two-sided ports face the device they connect to (SPEC-schaltplan-leitungen.md). */
export interface ChoosePortSidesParams {
  /** Only these connections; the only way to include one with the user's own waypoints. */
  connectionIds?: string[];
}

/** FACE: a switch's ports in the order its devices stand on the sheet (Jean-Luc, 21.11.). */
export interface RenumberPortsParams {
  deviceId: string;
}

/** FACE: move devices a little so lines run straight (SPEC-schaltplan-rahmen.md). */
export interface StraightenLinesParams {
  /** Only devices inside this room (location or area). */
  roomId?: string;
  /** How far a device may move, px (16–160, default 64). */
  maxShift?: number;
  /** How long to wait for the re-routed lines, ms (default 6000, max 15000). */
  waitMs?: number;
}

/** FACE: Claude lays one line itself (SPEC-schaltplan-leitungen.md). */
export interface SetConnectionPathParams {
  connectionId: string;
  /** Points on the canvas the line passes, in order (at most 50); empty = back to auto-routing. */
  waypoints: { x: number; y: number }[];
}

/** FACE: a PNG of the schematic (or one room) for the assistant to look at. */
export interface RenderSchematicParams {
  roomId?: string;
  /** Longest side of the picture in px (300–4000, default 1600). */
  maxSize?: number;
}

export interface CheckLayoutParams {
  /** Only this room and what is inside it (nested rooms, racks, devices). */
  roomId?: string;
}

export interface NewOdooDrawingParams {
  projectId: number;
  name: string;
  /** Store what is on the canvas as the new drawing instead of starting empty. */
  keepContent?: boolean;
  discardChanges?: boolean;
}

export const SAFE_DEVICE_FIELDS: Record<string, SafeFieldKind> = {
  label: "label",
  shortName: "shortName",
  hostname: "patch",
  color: "patch",
  headerColor: "patch",
  manufacturer: "patch",
  modelNumber: "patch",
  referenceUrl: "patch",
  category: "patch",
  note: "patch",
  serialNumber: "patch",
  voltage: "patch",
  powerDrawW: "patch",
  powerCapacityW: "patch",
  thermalBtuh: "patch",
  poeBudgetW: "patch",
  poeDrawW: "patch",
  unitCost: "patch",
  heightMm: "patch",
  widthMm: "patch",
  depthMm: "patch",
  weightKg: "patch",
  isSpare: "patch",
  isVenueProvided: "patch",
  useShortName: "patch",
  wrapLabel: "patch",
};

/** Bring the devices placed from a template up to its current definition (asked for
 *  01.12.2026, when the Audac speakers gained an output). Connections stay on their ports. */
export interface UpdateDevicesFromTemplateParams {
  /** Template id; every device on the schematic placed from it is updated. */
  templateId?: string;
  /** Or these devices: each is updated against its own template (all instances of those
   *  templates follow, so one model never reads two ways in one drawing). */
  deviceIds?: string[];
}
