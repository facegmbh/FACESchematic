/**
 * MCP tool catalog: the Ship-1 "working core" tools, the Ship-2 "editing & layout"
 * tools (move_device, delete_connection), the Ship-3 "batch" tools (add_devices,
 * connect_devices_batch), the Ship-4 "rooms" tools (create_room,
 * place_device_in_room), the Ship-5 "annotations" tool (add_note), the Ship-6
 * "slots / modular chassis" tools (list_slot_cards, install_card, remove_card), and the
 * Ship-7 "racks / rack elevation" tools (list_racks, create_rack, place_device_in_rack,
 * remove_device_from_rack), the Ship-8 "notes" tools (update_note, delete_note;
 * get_schematic also reports rooms + notes), and the Ship-9 "batch structural" tools
 * (install_card_batch, place_device_in_rack_batch), and the Ship-10 "floorplan" tools
 * (list_floorplans … delete_floorplan_note) that fill a scaled plan drawing, and the Ship-11 line tools
 * (list_floorplan_lines, sync_floorplan_lines, update_floorplan_line, speaker_load_report) that bind amplifier
 * channels to plan lines and check their load. Each entry is a plain JSON-Schema tool
 * definition; the call is relayed verbatim to the editor over the bridge, which validates
 * and executes it against the live store.
 *
 * In AV terms the user sees Device / Connection / Port; these tool names and the
 * docs use the same AV language.
 */
export interface ToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const noArgs = { type: "object", properties: {}, additionalProperties: false };

/** One port as create_/update_device_template take it. */
const PORT_ITEM = {
  type: "object",
  properties: {
    id: { type: "string", description: "Leave out for a new port (ids become p1, p2 …). On update_device_template: the id of an existing port to keep or change." },
    label: { type: "string" },
    signalType: { type: "string", description: "A signal type of the app, e.g. analog-audio, speaker-level, ethernet, dante, hdmi, serial, power." },
    direction: { type: "string", enum: ["input", "output", "bidirectional"] },
    connectorType: { type: "string", description: "e.g. xlr-3, combo-xlr-trs, phoenix, rj45, hdmi, db9, iec, speakon." },
    section: { type: "string", description: "Group heading on the device, e.g. \"Eingänge\"." },
    multiConnect: { type: "boolean" },
    poeDrawW: { type: "number" },
    notes: { type: "string" },
  },
  additionalProperties: false,
};

/** What a cable, duct or tray on a floorplan can be given (add_floorplan_cables, update_floorplan_cable). */
const CABLE_PROPERTIES = {
  kind: { type: "string", enum: ["cable", "duct", "tray"], description: "Default cable. duct = Kanal, tray = Kabelbühne." },
  points: {
    type: "array",
    minItems: 2,
    items: { type: "object", properties: { xM: { type: "number" }, yM: { type: "number" } }, required: ["xM", "yM"], additionalProperties: false },
    description: "The course, metres from the drawing area's top-left corner.",
  },
  laying: { type: "string", enum: ["ceiling", "wall", "floor", "duct", "tray"], description: "How the cable is laid (default ceiling). Wall runs in the upper installation zone, 0.30 m below the ceiling." },
  heightM: { type: "number", description: "Height above the floor in metres — of a duct or tray, or of a cable laid in one. Defaults: duct 1.10, tray 0.30 below the ceiling, floor duct 0." },
  fromSymbolId: { type: "string", description: "Symbol the start hangs on." },
  toSymbolId: { type: "string", description: "Symbol the end hangs on." },
  fromRiserId: { type: "string", description: "Riser point of this plan the start sits on (list_floorplans → riserPoints). The cable comes from another storey there." },
  toRiserId: { type: "string", description: "Riser point of this plan the end sits on. The cable goes on from there on another storey." },
  fromText: { type: "string", description: "Start that leaves the plan, e.g. \"UV EG\"." },
  fromExtraM: { type: "number", description: "Metres the cable still runs beyond that start (riser, way to the board)." },
  toText: { type: "string" },
  toExtraM: { type: "number" },
  abgang: {
    type: "object",
    properties: { pageId: { type: "string" }, abgangId: { type: "string" } },
    required: ["pageId", "abgangId"],
    additionalProperties: false,
    description: "Outgoing cable of a Verteiler page this cable is.",
  },
  connectionId: { type: "string", description: "Connection (edge id) of the schematic this cable is." },
  type: { type: "string", description: "Own cable type, only without a reference, e.g. \"NYM-J 3×1,5\"." },
  number: { type: "string", description: "Own cable number, only without a reference." },
  extraM: { type: "number", description: "Extra metres by hand (loop, spare)." },
  widthMm: { type: "number", description: "Duct / tray: real width in mm." },
  label: { type: "string", description: "Duct / tray: its name." },
} as const;

/** A cable of a Verteiler (feed cable, outgoing cable). */
const VERTEILER_LEITUNG = {
  type: "object",
  properties: {
    typ: { type: "string", description: "e.g. NYM-J, NYY-J, H07RN-F, J-Y(St)Y." },
    adern: { type: "number", description: "Number of cores, e.g. 3 or 5." },
    querschnittMm2: { type: "number", description: "Cross-section in mm², e.g. 1.5 or 2.5." },
    laengeM: { type: "number", description: "Length in metres, for the voltage drop hint." },
    nummer: { type: "string", description: "Cable number, e.g. W12." },
    verlegeart: { type: "string", enum: ["A1", "A2", "B1", "B2", "C", "E"], description: "Installation method of DIN VDE 0298-4; empty = the board's default." },
  },
  additionalProperties: false,
};

/** The head fields create_verteiler and update_verteiler share. */
const VERTEILER_KOPF = {
  titel: { type: "string", description: "Title in the title block. Default \"Verteilerdokumentation - Klemmleistenplan 230V/400V Netz\"." },
  zeichnungsnummer: { type: "string" },
  erstelltVon: { type: "string" },
  genehmigtVon: { type: "string" },
  darstellung: { type: "string", enum: ["allpolig", "einpolig"], description: "All-pole (every conductor drawn, default) or single-line." },
  deckblatt: { type: "boolean", description: "Cover sheet in the PDF (default true)." },
  paperId: { type: "string", enum: ["iso-a4", "iso-a3"], description: "Paper, landscape. Default iso-a4." },
  einspeisung: {
    type: "object",
    properties: {
      netzform: { type: "string", enum: ["TN-S", "TN-C-S", "TN-C", "TT"] },
      leiter: { type: "string", enum: ["L1L2L3NPE", "L1L2L3PEN", "L1NPE"], description: "Conductors that arrive. L1NPE = single-phase board." },
      vorsicherung: { type: "string", description: "Upstream protection as text, e.g. \"3×35 A gL in HV\"." },
      zuleitung: { ...VERTEILER_LEITUNG, type: ["object", "null"], description: "Feed cable; null removes it." },
    },
    additionalProperties: false,
  },
  knxLinien: {
    type: "array",
    description: "KNX lines of this board, replacing all there are. Bus power supplies that sit behind a breaker are elements (art netzteil) in the tree; list them here too so the line is documented.",
    items: {
      type: "object",
      properties: {
        id: { type: "string", description: "Keep an existing line's id (list_verteiler); leave out for a new one." },
        adresse: { type: "string", description: "Line address, e.g. \"1.1\"." },
        geraete: {
          type: "array",
          items: {
            type: "object",
            properties: {
              art: { type: "string", enum: ["netzteil", "ip-router", "linienkoppler", "sonstiges"] },
              kennzeichen: { type: "string", description: "e.g. -T1." },
              bezeichnung: { type: "string" },
              pa: { type: "string", description: "Physical address, e.g. 1.1.0." },
            },
            additionalProperties: false,
          },
        },
      },
      required: ["adresse"],
      additionalProperties: false,
    },
  },
  aufbau: {
    type: "object",
    description: "Enclosure and DIN rails for the Aufbauplan. Devices are placed on the rails automatically in plan order; moving single devices stays manual in the editor.",
    properties: {
      gehaeuse: { type: ["string", "null"], description: "Enclosure as text, e.g. \"Hager Volta VA48N, 4 Reihen\"." },
      reihen: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          properties: {
            teLaenge: { type: "number", description: "Rail length in TE (18 mm modules), e.g. 12." },
            art: { type: "string", enum: ["geraete", "klemmen"], description: "Device rail (default) or terminal rail." },
            name: { type: "string" },
          },
          required: ["teLaenge"],
          additionalProperties: false,
        },
      },
      reserveProzent: { type: "number", description: "Free space asked for, in percent (default 20)." },
    },
    additionalProperties: false,
  },
  listen: {
    type: "object",
    description: "Which lists follow the plan in the PDF; a field left out stays as it is (default all on).",
    properties: {
      stromkreise: { type: "boolean" },
      klemmen: { type: "boolean" },
      kabel: { type: "boolean" },
      aktoren: { type: "boolean" },
    },
    additionalProperties: false,
  },
};

/** One cable of a Verteiler element or actuator channel. */
const VERTEILER_ABGANG = {
  type: "object",
  properties: {
    ziel: { type: "string", description: "Where the cable goes, written along it, e.g. \"Küche Steckdosen\"." },
    klemmleiste: { type: "string", description: "Terminal strip, e.g. \"-X1\". Default the strip used last on the board, else -X1." },
    klemmen: { type: "string", description: "Terminals as printed, e.g. \"12\" or \"4, 5, 6\" (phases), N and PE added unless only some are named (\"12, N\"). Default the next free ones." },
    leitung: VERTEILER_LEITUNG,
    stufe: { type: "string", enum: ["A", "P", "?"], description: "A = read off, P = plausibly derived, ? = open." },
    betriebsstromA: { type: "number", description: "Load current for the voltage drop hint, if known." },
  },
  additionalProperties: false,
};

/** A cable on update_verteiler_element: with abgangId an existing one. */
const VERTEILER_ABGANG_MIT_ID = {
  ...VERTEILER_ABGANG,
  properties: {
    abgangId: { type: "string", description: "Keep and change this cable (list_verteiler); leave out for a new one." },
    ...VERTEILER_ABGANG.properties,
    leitung: { ...VERTEILER_LEITUNG, type: ["object", "null"], description: "Replaces the cable data as a whole; null removes it." },
  },
};

/** The fields of one element as add_verteiler_elements takes it. */
const VERTEILER_ELEMENT_PROPS = {
  art: { type: "string", enum: ["sicherung", "ls", "fi", "fils", "sls", "hauptschalter", "spd", "zaehler", "schuetz", "aktor", "schalter", "stromstoss", "zeitschalter", "netzteil", "sonstiges"] },
  pole: { type: "string", enum: ["1P", "1P+N", "2P", "3P", "3P+N", "4P"], description: "Default as the editor's buttons: ls 1P, fi 3P+N, fils 1P+N, sicherung/sls/hauptschalter 3P, spd/zaehler 3P+N, devices 1P." },
  phase: { type: "string", enum: ["L1", "L2", "L3"], description: "Only for a single-phase element; default spread L1, L2, L3 in turn." },
  kennwerte: {
    type: "object",
    properties: {
      charakteristik: { type: "string", enum: ["B", "C", "D", "K", "Z", "E", "gL", "gG"] },
      nennstromA: { type: "number" },
      differenzstromMa: { type: "number", description: "RCD/RCBO, e.g. 30." },
      fiTyp: { type: "string", enum: ["A", "F", "B", "B+", "AC"] },
      text: { type: "string", description: "Anything else printed on the device." },
    },
    additionalProperties: false,
  },
  bezeichnung: { type: "string", description: "Name in the plan, e.g. \"Steckdosen Küche\" or \"KNX Spannungsversorgung\"." },
  system: { type: "string", enum: ["knx", "shelly", "sonstiges"], description: "For an aktor." },
  kennzeichen: { type: "string", description: "Only when the board is labelled differently from the derived numbering; a hand-set Kennzeichen is never renumbered." },
  templateId: { type: "string", description: "Library template with a terminal layout — DIN-rail devices only (aktor, netzteil, zeitschalter, stromstoss, schuetz, sonstiges)." },
  hersteller: { type: "string" },
  artikel: { type: "string" },
  teBreite: { type: "number", description: "Width in TE, only off the datasheet; default from the template or the TE table." },
  stufe: { type: "string", enum: ["A", "P", "?"] },
  abgaenge: { type: "array", items: VERTEILER_ABGANG, description: "Cables of this element." },
  kanaele: {
    type: "array",
    description: "Channels of an aktor with their cables. With a template only its channels exist (default all of them).",
    items: {
      type: "object",
      properties: {
        nr: { type: "string", description: "As printed, e.g. \"A\" or \"1\"." },
        bezeichnung: { type: "string" },
        ga: { type: "string", description: "KNX group address, documentation only." },
        abgaenge: { type: "array", items: VERTEILER_ABGANG },
      },
      required: ["nr"],
      additionalProperties: false,
    },
  },
  children: { type: "array", description: "Elements fed by this one (same shape).", items: { type: "object" } },
};

/** One element as add_verteiler_elements takes it; children nest. */
const VERTEILER_ELEMENT = {
  type: "object",
  properties: VERTEILER_ELEMENT_PROPS,
  required: ["art"],
  additionalProperties: false,
};

export const TOOLS: ToolDef[] = [
  {
    name: "get_schematic",
    description:
      "Get a summary of the current schematic: its name, every device (with ports), every connection, every room (container) and every note (text annotation). Call this first to see what already exists. Note ids and room ids here feed update_note/delete_note and place_device_in_room.",
    inputSchema: noArgs,
  },
  {
    name: "list_devices",
    description: "List the devices on the canvas with their ids, labels, type, manufacturer and position.",
    inputSchema: noArgs,
  },
  {
    name: "get_device",
    description:
      "Get one device's details, including its ports (id, label, direction, signal type, and exclusiveGroup when set — ports sharing one are alternative jacks on one signal path, so connect only one of them) and, for a modular chassis, its slots (id and slot family) — the slotId values that list_slot_cards and install_card need.",
    inputSchema: {
      type: "object",
      properties: { nodeId: { type: "string", description: "The device id." } },
      required: ["nodeId"],
      additionalProperties: false,
    },
  },
  {
    name: "search_templates",
    description:
      "Search the device template library (community library + this schematic's custom devices) by name, type or manufacturer. Returns templateId values to pass to add_device.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Free-text search, e.g. 'crestron switcher' or 'display'." },
        limit: { type: "number", description: "Max results (default 25)." },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "add_device",
    description:
      "Add a device to the canvas from a template. Use search_templates to get a templateId. Returns the new device's id.",
    inputSchema: {
      type: "object",
      properties: {
        templateId: { type: "string", description: "Template id from search_templates." },
        label: { type: "string", description: "Optional custom name; defaults to the template name." },
        x: { type: "number", description: "Optional canvas X position." },
        y: { type: "number", description: "Optional canvas Y position." },
      },
      required: ["templateId"],
      additionalProperties: false,
    },
  },
  {
    name: "set_device_property",
    description:
      "Set safe properties on a device (e.g. label, shortName, manufacturer, modelNumber, note, serialNumber, unitCost, power figures). Structural fields like ports and slots are not editable in this Beta and are rejected.",
    inputSchema: {
      type: "object",
      properties: {
        nodeId: { type: "string", description: "The device id." },
        properties: {
          type: "object",
          description: "Map of field name to new value (string, number or boolean).",
        },
      },
      required: ["nodeId", "properties"],
      additionalProperties: false,
    },
  },
  {
    name: "connect_devices",
    description:
      "Create a connection from one device's port to another's. For two-sided ports give the face: bidirectional ports use 'in'/'out'; passthrough ports use 'rear'/'front'. Plain ports need no face. The connection is validated before it is made. If it connects a second port of one exclusive group, it is still made and the result carries a warnings list.",
    inputSchema: {
      type: "object",
      properties: {
        sourceNodeId: { type: "string" },
        sourcePortId: { type: "string" },
        sourceFace: { type: "string", enum: ["in", "out", "rear", "front"], description: "Required only for two-sided source ports." },
        targetNodeId: { type: "string" },
        targetPortId: { type: "string" },
        targetFace: { type: "string", enum: ["in", "out", "rear", "front"], description: "Required only for two-sided target ports." },
      },
      required: ["sourceNodeId", "sourcePortId", "targetNodeId", "targetPortId"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_device",
    description: "Delete a device (and its connections) from the canvas.",
    inputSchema: {
      type: "object",
      properties: { nodeId: { type: "string", description: "The device id." } },
      required: ["nodeId"],
      additionalProperties: false,
    },
  },
  {
    name: "move_device",
    description:
      "Reposition a device on the canvas. x and y are in the same coordinate space get_device/get_schematic report for that device — canvas coordinates for a top-level device, or coordinates relative to its room/rack when the device has a parentId. This moves the device within its current container; it does not move a device into or out of a room or rack.",
    inputSchema: {
      type: "object",
      properties: {
        nodeId: { type: "string", description: "The device id." },
        x: { type: "number", description: "New X position." },
        y: { type: "number", description: "New Y position." },
      },
      required: ["nodeId", "x", "y"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_connection",
    description:
      "Remove a single connection from the canvas by its id (the connection ids are returned by get_schematic and connect_devices). Stubbed connections cannot be removed this way yet. Removing a connection that runs through a hidden adapter also removes that adapter and its other connection; the result then includes cascadedAdapter: true.",
    inputSchema: {
      type: "object",
      properties: {
        connectionId: { type: "string", description: "The connection (edge) id to remove." },
      },
      required: ["connectionId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_devices",
    description:
      "Add several devices to the canvas in one call — use this instead of repeated add_device calls when placing many devices. Best-effort: each device is added independently, and the result lists per-device success or failure (with the new device id) so you can retry only the ones that failed.",
    inputSchema: {
      type: "object",
      properties: {
        devices: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          description: "The devices to add.",
          items: {
            type: "object",
            properties: {
              templateId: { type: "string", description: "Template id from search_templates." },
              label: { type: "string", description: "Optional custom name; defaults to the template name." },
              x: { type: "number", description: "Optional canvas X position." },
              y: { type: "number", description: "Optional canvas Y position." },
            },
            required: ["templateId"],
            additionalProperties: false,
          },
        },
      },
      required: ["devices"],
      additionalProperties: false,
    },
  },
  {
    name: "connect_devices_batch",
    description:
      "Make several connections in one call — use this instead of repeated connect_devices calls. Best-effort: each connection is attempted independently and the result lists per-connection success or failure. Connections are applied in array order, so an earlier one can affect a later one (for example, using up a single-link port). For two-sided ports give the face: bidirectional ports use 'in'/'out'; passthrough ports use 'rear'/'front'.",
    inputSchema: {
      type: "object",
      properties: {
        connections: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          description: "The connections to make.",
          items: {
            type: "object",
            properties: {
              sourceNodeId: { type: "string" },
              sourcePortId: { type: "string" },
              sourceFace: { type: "string", enum: ["in", "out", "rear", "front"], description: "Required only for two-sided source ports." },
              targetNodeId: { type: "string" },
              targetPortId: { type: "string" },
              targetFace: { type: "string", enum: ["in", "out", "rear", "front"], description: "Required only for two-sided target ports." },
            },
            required: ["sourceNodeId", "sourcePortId", "targetNodeId", "targetPortId"],
            additionalProperties: false,
          },
        },
      },
      required: ["connections"],
      additionalProperties: false,
    },
  },
  {
    name: "create_room",
    description:
      "Create a room — a labelled container on the canvas that devices can be placed inside (use place_device_in_room). Returns the new room's id. width/height are optional (default 400x300; minimums 200x150). Any existing devices already inside the new room's bounds are absorbed into it and listed in absorbedDeviceIds (their coordinates become relative to the room, so re-read them before reusing old positions). Rooms are LOCATIONS (chapel, sacristy, technical room …), not trades: with parentRoomId the room is created inside another room (x/y relative to it) — refused if it does not fit. For a rack or wall cabinet use add_rack_to_room instead.",
    inputSchema: {
      type: "object",
      properties: {
        label: { type: "string", description: "The room's name, shown on the canvas." },
        x: { type: "number", description: "Room top-left X position on the canvas." },
        y: { type: "number", description: "Room top-left Y position on the canvas." },
        width: { type: "number", description: "Optional room width (minimum 200; default 400)." },
        height: { type: "number", description: "Optional room height (minimum 150; default 300)." },
        parentRoomId: { type: "string", description: "Create the room inside this room; x/y are then relative to it." },
      },
      required: ["label", "x", "y"],
      additionalProperties: false,
    },
  },
  {
    name: "place_device_in_room",
    description:
      "Place a device inside a room. x and y are the device's position relative to the room's top-left corner (default 16,16). The device's center must land inside the room or the call fails without changing anything, so a device is never reported as placed when it isn't. To reposition a device that is already in a room, use move_device instead.",
    inputSchema: {
      type: "object",
      properties: {
        deviceId: { type: "string", description: "The device id." },
        roomId: { type: "string", description: "The room id (from get_schematic or create_room)." },
        x: { type: "number", description: "Optional X relative to the room's top-left corner (default 16)." },
        y: { type: "number", description: "Optional Y relative to the room's top-left corner (default 16)." },
      },
      required: ["deviceId", "roomId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_note",
    description:
      "Add a text note (a sticky-note card) to the canvas to annotate or explain the schematic. The text is shown literally (it is escaped, and line breaks are kept). Returns the new note's id. Notes can't yet be listed, edited, or deleted through the assistant — do that in the editor.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The note's text. Shown literally; newlines become line breaks." },
        x: { type: "number", description: "Note top-left X position on the canvas." },
        y: { type: "number", description: "Note top-left Y position on the canvas." },
      },
      required: ["text", "x", "y"],
      additionalProperties: false,
    },
  },
  {
    name: "list_slot_cards",
    description:
      "List the expansion cards that fit a given slot on a modular device (chassis). A device's slots come from get_device. Returns the card templateId values to pass to install_card. If the full community library hasn't been loaded yet this session, call search_templates once first so live-library cards are included.",
    inputSchema: {
      type: "object",
      properties: {
        deviceId: { type: "string", description: "The modular device (chassis) id." },
        slotId: { type: "string", description: "The slot id from get_device's slots." },
      },
      required: ["deviceId", "slotId"],
      additionalProperties: false,
    },
  },
  {
    name: "install_card",
    description:
      "Install an expansion card into an empty slot on a modular device. Use list_slot_cards to get a compatible card templateId. The card's slot family must match the slot's, or the call is refused. If the slot already holds a card, remove it first with remove_card (installing never silently replaces a card). Returns the installed card and the ids of the ports it added.",
    inputSchema: {
      type: "object",
      properties: {
        deviceId: { type: "string", description: "The modular device (chassis) id." },
        slotId: { type: "string", description: "The empty slot's id from get_device's slots." },
        cardTemplateId: { type: "string", description: "A card templateId from list_slot_cards." },
      },
      required: ["deviceId", "slotId", "cardTemplateId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_card",
    description:
      "Remove the card from a filled slot on a modular device, emptying the slot. This also removes the card's ports and any connections on them. Fails if the slot is already empty.",
    inputSchema: {
      type: "object",
      properties: {
        deviceId: { type: "string", description: "The modular device (chassis) id." },
        slotId: { type: "string", description: "The filled slot's id from get_device's slots." },
      },
      required: ["deviceId", "slotId"],
      additionalProperties: false,
    },
  },
  {
    name: "list_racks",
    description:
      "List the rack elevations: every rack-elevation page, each rack on it (id, label, type, height in U, depth) and the devices currently placed in each rack (placementId, device, U position, face). Rack elevations are a separate view from the schematic canvas. Call this first to get the pageId/rackId/placementId values the other rack tools need.",
    inputSchema: noArgs,
  },
  {
    name: "create_rack",
    description:
      "Create an equipment rack. If pageId is omitted a new rack-elevation page is created to hold it; pass a pageId from list_racks to add the rack to an existing page. Returns the new pageId and rackId. Height (U) and depth (mm) are clamped to the editor's ranges (2–60U, 100–2000mm).",
    inputSchema: {
      type: "object",
      properties: {
        label: { type: "string", description: "Rack name (default \"Rack\")." },
        heightU: { type: "number", description: "Rack height in rack units (2–60, default 42)." },
        rackType: {
          type: "string",
          enum: ["floor-19", "wall-mount", "desktop", "open-2post", "open-4post"],
          description: "Rack enclosure type (default \"floor-19\").",
        },
        depthMm: { type: "number", description: "Rack depth in mm (100–2000, default 600)." },
        pageId: { type: "string", description: "Existing rack-elevation page id from list_racks. Omit to create a new page." },
        pageLabel: { type: "string", description: "Name for the new rack page (used only when pageId is omitted; default \"Rack Elevation\")." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "place_device_in_rack",
    description:
      "Mount a device from the schematic into a rack at a U position. The device's height in U is inferred from its physical dimensions, and half-rack gear is placed on a free side automatically. Gear too small to rack-mount directly is placed on an auto-created 1U shelf (the response includes that shelfId; remove_device_from_rack cleans the shelf up for you unless you've since edited it in the editor). Fails if the U span is occupied or out of the rack's bounds, if the device is already placed in a rack (remove it first), for a rear placement on a 2-post rack, or if the device is too wide to fit a 19\" rack. uPosition is 1-based from the bottom. If the rack has a box on the schematic (add_rack_to_room), the device is also moved into that box (rackRoomId in the response); the box shows its gear side by side by signal flow and fits itself.",
    inputSchema: {
      type: "object",
      properties: {
        deviceId: { type: "string", description: "The device id from get_schematic / list_devices." },
        rackId: { type: "string", description: "The target rack id from list_racks." },
        uPosition: { type: "number", description: "Bottom U position (1-based, from the bottom)." },
        face: { type: "string", enum: ["front", "rear"], description: "Which face to mount on (default \"front\")." },
      },
      required: ["deviceId", "rackId", "uPosition"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_device_from_rack",
    description:
      "Remove a device's rack placement (from list_racks) so its U position frees up. The device stays on the schematic; only its position in the rack is removed. If the device sat on a 1U shelf that this bridge auto-created for it (and you haven't adopted that shelf by editing it or adding another device), the empty shelf is removed too (its id is returned as removedShelfId).",
    inputSchema: {
      type: "object",
      properties: {
        placementId: { type: "string", description: "The placement id from list_racks." },
      },
      required: ["placementId"],
      additionalProperties: false,
    },
  },
  {
    name: "update_note",
    description:
      "Replace the text of an existing note (text annotation). Get note ids from get_schematic. The text is shown literally (HTML-escaped) and newlines become line breaks; this replaces the note's whole content, so a note with rich formatting from the editor becomes plain text.",
    inputSchema: {
      type: "object",
      properties: {
        noteId: { type: "string", description: "The note id from get_schematic's notes." },
        text: { type: "string", description: "The new note text." },
      },
      required: ["noteId", "text"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_note",
    description:
      "Delete a note (text annotation) by id. Get note ids from get_schematic. Only the note is removed; devices, rooms and connections are untouched.",
    inputSchema: {
      type: "object",
      properties: {
        noteId: { type: "string", description: "The note id from get_schematic's notes." },
      },
      required: ["noteId"],
      additionalProperties: false,
    },
  },
  {
    name: "install_card_batch",
    description:
      "Install several expansion cards into modular-chassis slots in one call — use this instead of repeated install_card calls. Best-effort: each install is attempted independently and the result lists per-item success or failure. Items are applied in array order, so an earlier install can affect a later one (two installs into the same slot leave only the first; a card that adds sub-slots can make a later install into one of them valid). Each card's slot family must match its slot, and a filled slot is never silently overwritten.",
    inputSchema: {
      type: "object",
      properties: {
        installs: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          description: "The cards to install.",
          items: {
            type: "object",
            properties: {
              deviceId: { type: "string", description: "The modular device (chassis) id." },
              slotId: { type: "string", description: "The empty slot's id from get_device's slots." },
              cardTemplateId: { type: "string", description: "A card templateId from list_slot_cards." },
            },
            required: ["deviceId", "slotId", "cardTemplateId"],
            additionalProperties: false,
          },
        },
      },
      required: ["installs"],
      additionalProperties: false,
    },
  },
  {
    name: "place_device_in_rack_batch",
    description:
      "Mount several devices into racks in one call — use this instead of repeated place_device_in_rack calls. Best-effort: each placement is attempted independently and the result lists per-item success or failure. Placements are applied in array order, so an earlier one can affect a later one (it consumes the U span / half-rack side; a device already placed by an earlier item is rejected by a later one). Each item names its own rack; the same occupancy, 2-post-rear, already-placed, oversize and shelf-only (auto-shelf) handling as place_device_in_rack applies per item.",
    inputSchema: {
      type: "object",
      properties: {
        placements: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          description: "The rack placements to make.",
          items: {
            type: "object",
            properties: {
              deviceId: { type: "string", description: "The device id from get_schematic / list_devices." },
              rackId: { type: "string", description: "The target rack id from list_racks." },
              uPosition: { type: "number", description: "Bottom U position (1-based, from the bottom)." },
              face: { type: "string", enum: ["front", "rear"], description: "Which face to mount on (default \"front\")." },
            },
            required: ["deviceId", "rackId", "uPosition"],
            additionalProperties: false,
          },
        },
      },
      required: ["placements"],
      additionalProperties: false,
    },
  },
  // ── Floorplans (Ship 10) ─────────────────────────────────────────
  {
    name: "list_floorplans",
    description:
      "List the floorplan pages — scaled plan drawings built on an architect's drawing. For each page: paper, scale, the real-world extent the sheet covers in metres, whether an underlay is imported and calibrated, the symbol groups (legend rows) with their groupIds, every placed symbol (symbolId, number, linked device, position in metres), the legend box text, the drawing block (title, fields, revision table, disclaimer) and the free text notes. Positions are real-world METRES from the top-left corner of the sheet's drawing area, x right, y down. Call this first to get the pageId / groupId / symbolId / noteId values the other floorplan tools need.",
    inputSchema: noArgs,
  },
  {
    name: "create_floorplan",
    description:
      "Create a floorplan page (default A1 landscape at 1:50) and return its summary. The architect's drawing itself (PDF/image underlay) has to be imported and calibrated in the editor by the user — say so if it is missing. Then add symbol groups, place symbols, and fill the legend and drawing block.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["generic", "loudspeaker", "wifi"], description: "Optional heading preset. A plan has no fixed type: speakers, access points, cameras … can share one plan, each group with its own numbering. \"loudspeaker\" writes the Beschallungsplan headings and makes the groups number per amplifier line; \"wifi\" writes the Wi-Fi headings and switches the heatmap on. Default generic." },
        label: { type: "string", description: "Tab name and default drawing title, e.g. \"Erdgeschoss\" / \"Ground floor\"." },
        paperId: { type: "string", description: "Paper id: iso-a0, iso-a1 (default), iso-a2, iso-a3, iso-a4, letter, tabloid, ansi-c … arch-e." },
        orientation: { type: "string", enum: ["landscape", "portrait"], description: "Default landscape." },
        scaleDenominator: { type: "number", description: "Drawing scale denominator — 50 means 1:50 (default 50)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "update_floorplan",
    description: "Rename a floorplan page or change its paper, orientation or drawing scale. Changing the scale re-fits the underlay so the building keeps its real size; symbols keep their real-world positions.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Floorplan page id from list_floorplans." },
        label: { type: "string" },
        kind: { type: "string", enum: ["generic", "loudspeaker", "wifi"], description: "Apply a heading preset: legend title, notes heading, revision headers and drawing block field labels (headings a person typed stay). \"loudspeaker\" also makes every group number per amplifier line; \"wifi\" switches the heatmap on. The plan keeps no type." },
        labelTemplate: { type: "string", description: "How symbol labels are composed: {{line}}, {{n}}, {{group}}, {{device}}. Empty string restores the default {{line}}.{{n}} (a symbol without a line is just its number)." },
        paperId: { type: "string" },
        orientation: { type: "string", enum: ["landscape", "portrait"] },
        scaleDenominator: { type: "number", description: "50 means 1:50." },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_floorplan_group",
    description:
      "Add a symbol group to a floorplan — one legend row: a color, a shape and the model it stands for (e.g. \"LS Gastro\" / \"Bose DM6SE black | cable 2×2.5 mm²\"). Returns the groupId that place_floorplan_symbols needs. Set labelPrefix (\"1.1\" or \"SB.\") to seed the group's auto-numbering.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Floorplan page id from list_floorplans." },
        label: { type: "string", description: "Legend headline, e.g. \"Ceiling speakers\"." },
        color: { type: "string", description: "#rrggbb. Omit to take the next palette color." },
        shape: { type: "string", enum: ["circle", "square", "triangle", "diamond", "projector", "rack", "display", "camera"], description: "Default circle. projector / rack / display / camera are top-view pictograms." },
        description: { type: "string", description: "Legend sub-line: model, finish, cable spec." },
        installNote: { type: "string", description: "Mounting note printed under the group's legend row and wrapped to the box, e.g. \"Montagehöhe 2,5 m, Blick auf die Zufahrt\". Defaults to the template's install note." },
        labelPrefix: { type: "string", description: "Numbering seed: \"1.1\" → 1.1, 1.2 …; \"SB.\" → SB.1, SB.2 …; \"AP\" → AP1, AP2 …" },
        numbering: { type: "string", enum: ["sequence", "line"], description: "How new symbols of the group are numbered: \"line\" per amplifier line (4.1, 4.2 …; a speaker wired to an amplifier channel takes its line by itself), \"sequence\" on from the group's last number. Default from the template: speakers \"line\", access points \"sequence\" with prefix AP, everything else \"sequence\"." },
        templateId: { type: "string", description: "Device template this group stands for (from search_templates / get_device). The template brings its legend line — manufacturer, model and the fixed install cable written on it — its product image and its standing install note (printed under the group's legend row), unless you pass description/imageUrl/installNote yourself." },
        imageCaption: { type: "string", description: "Caption for the group's product image in the legend, e.g. \"DM6SE\" (defaults to the template's model number)." },
        imageUrl: { type: "string", description: "https URL of the product shot for the legend. Defaults to the template's image when templateId is given." },
        glyph: { type: "string", description: "One or two characters drawn inside every symbol of the group, e.g. \"S\"." },
        rotationDeg: { type: "number", description: "Direction new symbols of this group face, in degrees clockwise. 0 = as drawn." },
        outlineColor: { type: "string", description: "#rrggbb outline around the symbol body. Omit for the default dark ink." },
        outlineWidthMm: { type: "number", description: "Outline thickness on paper in mm. 0 draws no outline; omit to scale with the symbol size." },
        trueSize: { type: "boolean", description: "Draw the group's symbols as the devices' own outlines at the plan's scale instead of pictograms. Needs width and depth (or height) on the device; list_floorplans names the symbols that lack them under symbolsWithoutSize." },
        footprint: { type: "string", enum: ["depth", "height"], description: "Sides seen from above with trueSize: depth = width × depth (standing, hanging, on a wall; default), height = width × height (lying flat in the ceiling, like a ceiling loudspeaker)." },
        hiddenInLegend: { type: "boolean", description: "Keep the group off the legend box." },
        hidden: { type: "boolean", description: "Switch the group off as a layer: its symbols leave the sheet, the export and the legend but stay in the project. Lets one drawing yield a sheet per trade." },
        symbolLibraryId: { type: "string", description: "Plan symbol from a library, by id from search_plan_symbols — drawn instead of shape/color/glyph. BHE ids for security devices (\"9-1-kameras/fix-dome\"), EN 60617-11 ids for electrical and telecom installation (\"qet:11-13-steckdosen/en-60617-11-13-04\"). An unknown id is refused with the closest matches. Empty string removes it. With templateId, the model's own plan symbol is taken unless you pass this. A group without templateId is a layer that holds several symbols (\"Elektro\", \"Sicherheitstechnik\"): this is then the symbol its symbols draw unless they carry their own (place_floorplan_symbols → symbolLibraryId)." },
        symbolFill: { type: "string", description: "\"#ffffff\" puts the library symbol on a white background; empty string removes it. Library symbols (BHE, EN 60617) are norm symbols and always drawn black — no other fill and no colour; the group colour marks the layer on screen only." },
      },
      required: ["pageId", "label"],
      additionalProperties: false,
    },
  },
  {
    name: "update_floorplan_group",
    description: "Change a symbol group's label, color, shape, description, mounting note, numbering prefix, template binding, image caption, plan symbol or legend visibility. Only the properties you pass change.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        groupId: { type: "string", description: "Group id from list_floorplans / add_floorplan_group." },
        label: { type: "string" },
        color: { type: "string", description: "#rrggbb" },
        shape: { type: "string", enum: ["circle", "square", "triangle", "diamond", "projector", "rack", "display", "camera"] },
        description: { type: "string" },
        installNote: { type: "string", description: "Mounting note under the group's legend row; empty string removes it." },
        labelPrefix: { type: "string" },
        numbering: { type: "string", enum: ["sequence", "line"], description: "\"line\": per amplifier line (4.1, 4.2 …); \"sequence\": on from the group's last number. Symbols already placed keep their labels." },
        templateId: { type: "string" },
        imageCaption: { type: "string" },
        imageUrl: { type: "string", description: "https URL of the product shot; empty string removes it." },
        glyph: { type: "string" },
        rotationDeg: { type: "number", description: "Direction new symbols of this group face: clockwise degrees, 0 = right of the sheet. Symbols already placed keep theirs unless turnPlacedSymbols is true." },
        turnPlacedSymbols: { type: "boolean", description: "Also turn the group's symbols already on the plan to the group's rotationDeg." },
        outlineColor: { type: "string", description: "#rrggbb outline around the symbol body." },
        outlineWidthMm: { type: "number", description: "Outline thickness on paper in mm; 0 draws no outline." },
        trueSize: { type: "boolean", description: "Draw the group's symbols as the devices' own outlines at the plan's scale instead of pictograms. Needs width and depth (or height) on the device; list_floorplans names the symbols that lack them under symbolsWithoutSize." },
        footprint: { type: "string", enum: ["depth", "height"], description: "Sides seen from above with trueSize: depth = width × depth (standing, hanging, on a wall; default), height = width × height (lying flat in the ceiling, like a ceiling loudspeaker)." },
        hiddenInLegend: { type: "boolean" },
        hidden: { type: "boolean", description: "Switch the group off as a layer." },
        symbolLibraryId: { type: "string", description: "Plan symbol from a library, by id from search_plan_symbols — drawn instead of shape/color/glyph. BHE ids for security devices (\"9-1-kameras/fix-dome\"), EN 60617-11 ids for electrical and telecom installation (\"qet:11-13-steckdosen/en-60617-11-13-04\"). An unknown id is refused with the closest matches. Empty string removes it." },
        symbolFill: { type: "string", description: "\"#ffffff\" puts the library symbol on a white background; empty string removes it. Library symbols (BHE, EN 60617) are norm symbols and always drawn black — no other fill and no colour; the group colour marks the layer on screen only." },
      },
      required: ["pageId", "groupId"],
      additionalProperties: false,
    },
  },
  {
    name: "search_plan_symbols",
    description:
      "Find plan symbols for floorplan groups by name or chapter. Two libraries: BHE (German security engineering — cameras, detectors, sirens, panels, access control; only where the FACE server hands it to a signed-in tab) and EN 60617-11 (electrical and telecom installation — sockets 11-13, switches and push-buttons 11-14, luminaires 11-15, meters, door openers; always there). Returns ids for add_floorplan_group / update_floorplan_group's symbolLibraryId, each with its name, chapter and library, plus which libraries this tab has. Search in German, the libraries' language: \"Schutzkontakt\", \"Serienschalter\", \"Leuchte\", \"Rauchmelder\".",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Name or chapter, e.g. \"Steckdose\", \"Kamera\", \"11-14\"." },
        library: { type: "string", enum: ["bhe", "qet"], description: "Only this library: bhe = BHE security engineering, qet = EN 60617-11 installation. Default both." },
        limit: { type: "integer", minimum: 1, maximum: 80, description: "Most hits to return. Default 20." },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "place_floorplan_symbols",
    description:
      "Place device symbols on a floorplan in one call (best-effort, per-item results, applied in array order). Each symbol belongs to a group (its legend row) and ALWAYS stands for a device on the schematic, so the plan and the signal flow describe the same gear: pass deviceId for a device that exists (get_schematic), or templateId to add the device to the schematic together with the symbol (deviceLabel names it). With neither, the group's templateId is used; a group without one refuses the symbol. Never place a bare symbol — the result reports deviceId and deviceCreated for each. Positions are real-world METRES from the drawing area's top-left corner; a position beyond what the sheet covers at its scale is rejected (list_floorplans reports the covered extent). Numbering: pass lineNo (the amplifier line / circuit, e.g. \"4\" or \"SB\") and the symbol is labelled line.n with n continuing that line (4.1, 4.2 …) — the way loudspeaker plans read; without a line, a generic plan continues the group's own numbering. labelPosition puts the label N/NE/E/SE/S/SW/W/NW of the symbol, labelRotationDeg turns it.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Floorplan page id from list_floorplans." },
        symbols: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          items: {
            type: "object",
            properties: {
              groupId: { type: "string", description: "Group id from list_floorplans / add_floorplan_group." },
              deviceId: { type: "string", description: "Schematic device id this symbol stands for (get_schematic)." },
              templateId: { type: "string", description: "Without deviceId: device template to add to the schematic for this symbol (search_templates). Defaults to the group's templateId." },
              deviceLabel: { type: "string", description: "Label for the device added from templateId, e.g. \"Kamera Eingang\". Omit for the template's label." },
              xM: { type: "number", description: "Metres from the drawing area's left edge." },
              yM: { type: "number", description: "Metres from the drawing area's top edge." },
              label: { type: "string", description: "Symbol number, e.g. \"4.1\". Omit to auto-number." },
              lineNo: { type: "string", description: "Amplifier line / circuit the speaker hangs on (\"4\", \"SB\"); numbering runs per line." },
              seq: { type: "number", description: "Speaker number within the line; omit for the next free one." },
              labelPosition: { type: "string", enum: ["n", "ne", "e", "se", "s", "sw", "w", "nw"], description: "Side of the symbol the label sits on (default e)." },
              labelRotationDeg: { type: "number", description: "Clockwise label rotation in degrees." },
              rotationDeg: { type: "number", description: "Which way the symbol faces: clockwise degrees, 0 = right of the sheet, 90 = down, 180 = left, 270 = up. A camera, projector or display points this way. Omit to take the group's direction." },
              notes: { type: "string", description: "Per-symbol remark, kept in the plan's schedule." },
              symbolLibraryId: { type: "string", description: "This symbol's own plan symbol (search_plan_symbols), when its group holds several — one group \"Elektro\" with sockets, switches and luminaires, each drawn with its EN 60617-11 symbol, each its own legend row. Refused in a group with a templateId: that one draws the model's symbol. Omit to draw the group's." },
            },
            required: ["groupId", "xM", "yM"],
            additionalProperties: false,
          },
        },
      },
      required: ["pageId", "symbols"],
      additionalProperties: false,
    },
  },
  {
    name: "update_floorplan_symbol",
    description: "Move, renumber, regroup, relink, re-label or re-draw one symbol. Positions in metres as in place_floorplan_symbols; deviceId links another schematic device (a symbol cannot be unlinked — remove it instead). Changing lineNo/seq rebuilds the label from the page's template; labelPosition and labelRotationDeg place and turn the label around the symbol.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        symbolId: { type: "string", description: "Symbol id from list_floorplans / place_floorplan_symbols." },
        groupId: { type: "string" },
        deviceId: { type: "string", description: "Link another schematic device." },
        xM: { type: "number" },
        yM: { type: "number" },
        label: { type: "string" },
        lineNo: { type: ["string", "null"], description: "Amplifier line; null removes it." },
        seq: { type: "number" },
        labelPosition: { type: "string", enum: ["n", "ne", "e", "se", "s", "sw", "w", "nw"] },
        labelRotationDeg: { type: "number" },
        rotationDeg: { type: "number", description: "Turn the symbol: clockwise degrees, 0 = right of the sheet, 90 = down, 180 = left, 270 = up. Its coverage areas turn with it." },
        notes: { type: "string" },
        symbolLibraryId: { type: ["string", "null"], description: "This symbol's own plan symbol (search_plan_symbols), as in place_floorplan_symbols; null or empty string draws the group's again." },
      },
      required: ["pageId", "symbolId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_floorplan_symbol",
    description: "Remove one symbol from a floorplan. The linked device stays on the schematic.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" }, symbolId: { type: "string" } },
      required: ["pageId", "symbolId"],
      additionalProperties: false,
    },
  },
  {
    name: "set_floorplan_coverage",
    description:
      "Create or change one coverage area on a floorplan — what a camera sees, what a motion detector reaches. Say which area with coverageId (list_floorplans reports them under coverages), or with symbolId for the area anchored to a device symbol (it is created when the symbol has none; it then follows and turns with the symbol), or pass xM and yM for a new free-standing area. A camera's reach is COMPUTED from optics (megapixels, the opening angle and the DORI level) — to change it, change apertureDeg or optics; passing rangeM replaces the lens by a typed reach in metres, e.g. the distance to the opposite wall. The result says rangeFrom \"optics\" or \"typed\". Take angle and megapixels from the manufacturer's datasheet, not from memory. Only the properties you pass change.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        coverageId: { type: "string", description: "An existing area. From list_floorplans → coverages." },
        symbolId: { type: "string", description: "The area anchored to this symbol; created if the symbol has none." },
        shape: { type: "string", enum: ["sector", "circle", "rect"], description: "sector = wedge (camera, PIR), circle = all round, rect = corridor." },
        apertureDeg: { type: "number", description: "Opening angle of a sector, 1–360 — a lens's horizontal field of view at the zoom the plan should show. Refused on a detector whose model states its angle and on a camera with a fixed lens: those have no zoom, only the direction (and a camera's DORI level) is the plan's." },
        rangeM: { type: "number", description: "Reach in metres on site (0.5–300). Removes optics. Not together with optics. Refused on a detector whose model states its reach — a wall in the way cuts the drawn area short by itself." },
        widthM: { type: "number", description: "Width of a rect in metres." },
        rotationDeg: { type: "number", description: "Where the area looks: clockwise degrees, 0 = right of the sheet, 90 = down, 180 = left, 270 = up. On an area anchored to a symbol this turns the symbol too, so the camera on the plan points where it looks (as aiming it in the editor does)." },
        offsetDeg: { type: "number", description: "Anchored areas only: how far the area looks off the device's own direction — an off-axis lens. Default 0; leave it unless the lens really is mounted at an angle." },
        optics: {
          type: "object",
          description: "Camera optics: the reach then follows from the lens instead of being typed.",
          properties: {
            megapixels: { type: "number", description: "Sensor resolution as the datasheet states it — a 4K sensor is 8." },
            dori: { type: "string", enum: ["detect", "observe", "recognise", "identify"], description: "Level the drawn reach should still deliver (EN 62676-4). Default recognise." },
            aspectRatio: { type: "number", description: "Sensor width ÷ height. Default 16:9." },
          },
          required: ["megapixels"],
          additionalProperties: false,
        },
        xM: { type: "number", description: "Free-standing areas only: metres from the left of the drawing area." },
        yM: { type: "number", description: "Free-standing areas only: metres from the top of the drawing area." },
        label: { type: ["string", "null"], description: "Own caption at the far edge; null returns to the device's number." },
        hidden: { type: "boolean" },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_floorplan_coverage",
    description: "Remove one coverage area from a floorplan. The symbol it was anchored to stays.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" }, coverageId: { type: "string" } },
      required: ["pageId", "coverageId"],
      additionalProperties: false,
    },
  },
  {
    name: "set_floorplan_display",
    description:
      "Give a display symbol its true size and judge from where it can be read. The symbol is then drawn as a bar of the picture's real width instead of a pictogram. The display hangs where its symbol stands and faces the way the symbol is turned — move or turn the symbol (update_floorplan_symbol) to move or turn the display; an unturned display faces down the sheet. Pass diagonalIn (with aspect), or widthM and heightM for a video wall. The result reports the viewing distances after AVIXA DISCAS: farthestM and closestM seat for the task (\"bdm\" presentations, \"adm\" detail work, which needs pixelsV), and — once an audience area is set — what part of it lies outside the recommendation (issues too-far / too-near / too-oblique / behind) plus requiredHeightM, the picture height that would reach the last row. closestM needs lowerEdgeM. Take the diagonal and resolution from the datasheet or the offer, never guess them from a model name. Only the properties you pass change; the display is created when the symbol has none.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        symbolId: { type: "string", description: "The display's symbol. From list_floorplans → symbols." },
        diagonalIn: { type: "number", description: "Picture diagonal in inches (55, 65, 75, 86, 98 …). Not together with widthM / heightM." },
        aspect: { type: "string", description: "\"16:9\" (default), \"16:10\", \"21:9\", \"4:3\" or any \"w:h\"." },
        widthM: { type: "number", description: "Video wall or unusual format: picture width in metres. Together with heightM." },
        heightM: { type: "number", description: "Picture height in metres. Together with widthM." },
        lowerEdgeM: { type: ["number", "null"], description: "Lower edge of the picture above the floor, metres. Needed for the closest seat. null clears it." },
        pixelsV: { type: ["number", "null"], description: "Vertical pixel count (1080, 2160). Needed for task \"adm\". null clears it." },
        model: { type: ["string", "null"], description: "Model name for the caption." },
        task: { type: "string", enum: ["bdm", "adm"], description: "bdm = presentations and meetings (default), adm = detail work such as CAD or medical images." },
        elementPct: { type: "number", description: "BDM: height of the smallest character that must be read, percent of the picture height. Default 3 (farthest seat = 6 picture heights)." },
        eyeHeightM: { type: "number", description: "Eyes of a seated viewer above the floor, metres. Default 1.2." },
        audience: {
          type: ["object", "null"],
          description: "Where people sit: a rectangle parallel to the display. null removes it.",
          properties: {
            nearM: { type: "number", description: "Distance of the first row from the display, metres." },
            depthM: { type: "number", description: "First row to last row, metres." },
            widthM: { type: "number", description: "Width of the seating, metres." },
            offsetM: { type: "number", description: "Sideways shift of the seating against the display's centre line, metres. Default 0." },
          },
          required: ["nearM", "depthM", "widthM"],
          additionalProperties: false,
        },
        heatmap: { type: "boolean", description: "Colour the audience area by viewing quality. Default true." },
      },
      required: ["pageId", "symbolId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_floorplan_display",
    description: "Take the display size off a symbol: it is drawn as a pictogram again and its audience area goes with it. The symbol stays.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" }, symbolId: { type: "string" } },
      required: ["pageId", "symbolId"],
      additionalProperties: false,
    },
  },
  {
    name: "set_floorplan_legend",
    description:
      "Fill the legend box: its headline (e.g. \"BESCHALLUNG – LEGENDE & MONTAGE\"), the heading above the installation notes (e.g. \"MONTAGEHINWEISE\") and the notes themselves — one string per printed line, such as mounting instructions and cable specs per model. The rows of the legend (color, model, description) come from the symbol groups automatically. Only the properties you pass change; notes replaces the whole list.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        visible: { type: "boolean" },
        title: { type: "string" },
        notesTitle: { type: "string" },
        notes: { type: "array", items: { type: "string" }, description: "Installation notes, one per line." },
        showImages: { type: "boolean", description: "Show each group's product image." },
        onlyUsedGroups: { type: "boolean", description: "List only groups that have symbols on this plan." },
        showLines: { type: "boolean", description: "Print the line table (line → amplifier channel, quantity, load). Default on for loudspeaker plans with lines." },
        showStructures: { type: "boolean", description: "List beams and trusses: one row per truss type and one for beams, each with its total length. Default on when the plan has some." },
        linesTitle: { type: "string", description: "Heading of the line table, e.g. \"LINIEN / ENDSTUFENKANÄLE\"." },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "set_floorplan_drawing_block",
    description:
      "Fill the drawing block (title block / Plankopf) of a floorplan: the drawing title (\"Erdgeschoss\"), a subtitle, the label/value field grid (project, client, scale, sheet, date, drawn by …), the revision table, the small-print disclaimer, logo and north arrow. Field values may use tokens that resolve from the project title block and the page: {{showName}} {{venue}} {{designer}} {{engineer}} {{date}} {{drawingTitle}} {{company}} {{revision}} {{scale}} {{sheetSize}} {{pageLabel}} {{projectName}}. fields and revisions REPLACE the existing lists; to append one issue use add_floorplan_revision. Only the properties you pass change. The block's position on the sheet is dragged in the editor.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        visible: { type: "boolean" },
        title: { type: "string", description: "Drawing title, tokens allowed." },
        subtitle: { type: "string" },
        fields: {
          type: "array",
          items: {
            type: "object",
            properties: {
              label: { type: "string", description: "e.g. \"Bauvorhaben\"" },
              value: { type: "string", description: "Text or a {{token}}." },
              wide: { type: "boolean", description: "Span both columns (addresses)." },
            },
            required: ["label", "value"],
            additionalProperties: false,
          },
        },
        revisions: {
          type: "array",
          description: "Whole revision history, oldest first.",
          items: {
            type: "object",
            properties: {
              index: { type: "string", description: "\"A\", \"B\", \"01\" … omit to continue the sequence." },
              date: { type: "string", description: "As printed, e.g. \"04.09.26\". Omit for today." },
              description: { type: "string" },
              author: { type: "string", description: "Drawn by (initials)." },
              checkedBy: { type: "string", description: "Checked by (initials)." },
            },
            required: ["description"],
            additionalProperties: false,
          },
        },
        revisionHeaders: {
          type: "array",
          minItems: 5,
          maxItems: 5,
          items: { type: "string" },
          description: "Column headers: index, date, description, author, checked — e.g. [\"Index\",\"Datum\",\"Änderungen\",\"Bearb.\",\"Gepr.\"].",
        },
        disclaimer: { type: "string", description: "Small print above the title." },
        showLogo: { type: "boolean" },
        showNorthArrow: { type: "boolean" },
        northRotationDeg: { type: "number", description: "Clockwise degrees; 0 = north up the sheet." },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_floorplan_revision",
    description: "Append one issue to a floorplan's revision table. Index and date default to the next letter/number in the sequence and today's date (dd.mm.yy).",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        description: { type: "string", description: "What changed in this issue." },
        index: { type: "string" },
        date: { type: "string" },
        author: { type: "string" },
        checkedBy: { type: "string" },
      },
      required: ["pageId", "description"],
      additionalProperties: false,
    },
  },
  {
    name: "add_floorplan_notes",
    description:
      "Add free text notes to a floorplan in one call (best-effort, per-item results) — installation hints and remarks written next to the symbols they concern (\"Automatiktür schließen\", \"Decke verstärken 1,2 × 0,6 m\"). Positions are real-world metres from the drawing area's top-left corner, like symbols. Notes wrap at widthMm (paper mm, default 60) and print at fontSizeMm (default 2.8).",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        notes: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          items: {
            type: "object",
            properties: {
              text: { type: "string" },
              xM: { type: "number" },
              yM: { type: "number" },
              widthMm: { type: "number", description: "Wrap width in paper mm (default 60)." },
              fontSizeMm: { type: "number", description: "Text size in paper mm (default 2.8)." },
              boxed: { type: "boolean", description: "White box behind the text (default true)." },
              color: { type: "string", description: "#rrggbb text color." },
            },
            required: ["text", "xM", "yM"],
            additionalProperties: false,
          },
        },
      },
      required: ["pageId", "notes"],
      additionalProperties: false,
    },
  },
  {
    name: "update_floorplan_note",
    description: "Change a floorplan note's text, position (metres), wrap width, size, box or color. Only the properties you pass change.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        noteId: { type: "string", description: "Note id from list_floorplans / add_floorplan_notes." },
        text: { type: "string" },
        xM: { type: "number" },
        yM: { type: "number" },
        widthMm: { type: "number" },
        fontSizeMm: { type: "number" },
        boxed: { type: "boolean" },
        color: { type: "string" },
      },
      required: ["pageId", "noteId"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_floorplan_note",
    description: "Delete a free text note from a floorplan.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" }, noteId: { type: "string" } },
      required: ["pageId", "noteId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_floorplan_structures",
    description:
      "Draw beams and trusses on a floorplan in one call (best-effort, per-item results). Each is a run of points (real-world metres from the drawing area's top-left corner, like symbols) drawn at its real width: a beam dashed with its two edges (it is overhead), a truss as its chords with the lacing between them. Each is labelled on the plan with type, length and underside height, e.g. \"Traverse F34 · 12,00 m · UK 4,50 m\". Trusses take their width from trussType (F32/F33/F34 = 290 mm, F23/F24 = 220 mm, F44 = 400 mm; default F34). They are drawings only — not devices on the schematic and not counted as material. File them under a groupId to switch them off with that layer.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        structures: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          items: {
            type: "object",
            properties: {
              kind: { type: "string", enum: ["beam", "truss"] },
              points: {
                type: "array",
                minItems: 2,
                items: { type: "object", properties: { xM: { type: "number" }, yM: { type: "number" } }, required: ["xM", "yM"], additionalProperties: false },
                description: "Centre line of the run, metres from the drawing area's top-left corner.",
              },
              trussType: { type: "string", enum: ["F32", "F33", "F34", "F23", "F24", "F44"], description: "Truss system (trusses only). Default F34." },
              widthMm: { type: "number", description: "Real width in mm; overrides the truss type's. A beam defaults to 240." },
              heightM: { type: "number", description: "Underside height above the floor in metres (written as UK)." },
              label: { type: "string", description: "Own name written first, e.g. \"Traverse Bühne\" or \"HEB 300\"." },
              groupId: { type: "string", description: "Symbol group (layer) it switches off with." },
              color: { type: "string", description: "#rrggbb line colour." },
              lineWidthMm: { type: "number", description: "Edge line weight on paper, mm (0.1–2; default 0.35)." },
              lineStyle: { type: "string", enum: ["solid", "dashed"], description: "Default: beam dashed, truss solid." },
              fillColor: { type: ["string", "null"], description: "#rrggbb fill between the edges; null removes it." },
              fillOpacity: { type: "number", description: "Fill opacity 0–1 (default 0.25)." },
              showCaption: { type: "boolean", description: "false hides the caption." },
              captionType: { type: "boolean", description: "Name the kind/truss type in the caption (default true)." },
              captionLength: { type: "boolean", description: "Name the length (default true)." },
              captionHeight: { type: "boolean", description: "Name the underside height (default true)." },
              captionSide: { type: "string", enum: ["above", "below"] },
              captionSizeMm: { type: "number", description: "Caption size on paper, mm (1–10; default 2.5)." },
            },
            required: ["kind", "points"],
            additionalProperties: false,
          },
        },
      },
      required: ["pageId", "structures"],
      additionalProperties: false,
    },
  },
  {
    name: "update_floorplan_structure",
    description: "Change a beam or truss: kind, run (points in metres), truss type, width, underside height, label, layer, hidden, and how it is drawn (colour, line weight and style, fill, caption on/off, its parts, side and size). Only what you pass changes.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        structureId: { type: "string", description: "Structure id from list_floorplans / add_floorplan_structures." },
        kind: { type: "string", enum: ["beam", "truss"] },
        points: {
          type: "array",
          minItems: 2,
          items: { type: "object", properties: { xM: { type: "number" }, yM: { type: "number" } }, required: ["xM", "yM"], additionalProperties: false },
        },
        trussType: { type: "string", enum: ["F32", "F33", "F34", "F23", "F24", "F44"] },
        widthMm: { type: "number" },
        heightM: { type: "number" },
        label: { type: "string" },
        groupId: { type: "string" },
        hidden: { type: "boolean" },
        color: { type: "string", description: "#rrggbb line colour." },
        lineWidthMm: { type: "number", description: "Edge line weight on paper, mm (0.1–2; default 0.35)." },
        lineStyle: { type: "string", enum: ["solid", "dashed"], description: "Default: beam dashed, truss solid." },
        fillColor: { type: ["string", "null"], description: "#rrggbb fill between the edges; null removes it." },
        fillOpacity: { type: "number", description: "Fill opacity 0–1 (default 0.25)." },
        showCaption: { type: "boolean", description: "false hides the caption." },
        captionType: { type: "boolean", description: "Name the kind/truss type in the caption (default true)." },
        captionLength: { type: "boolean", description: "Name the length (default true)." },
        captionHeight: { type: "boolean", description: "Name the underside height (default true)." },
        captionSide: { type: "string", enum: ["above", "below"] },
        captionSizeMm: { type: "number", description: "Caption size on paper, mm (1–10; default 2.5)." },
      },
      required: ["pageId", "structureId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_floorplan_structure",
    description: "Remove a beam or truss from a floorplan.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" }, structureId: { type: "string" } },
      required: ["pageId", "structureId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_floorplan_cables",
    description:
      "Draw cables on a floorplan, and the ducts and trays they run along, in one call (best-effort, per-item results). A cable is drawn where it runs (points in real-world metres from the drawing area's top-left corner, like symbols) and points at what it is in the project: an outgoing cable of a Verteiler page (abgang) or a connection of the schematic (connectionId) — number, type and colour are read from there, and the measured length appears at that Abgang and in the cable schedule. Length = course at the plan's scale + the height each end runs up or down (room height of the plan, mounting height of the end symbol, by way of laying) + the project's extras (10 % and 2 m per end at a board or rack by default). Give fromSymbolId / toSymbolId so the ends hang on symbols; with both and no points the cable is a straight line. An end that leaves the plan takes fromText / toText (\"UV EG\", \"→ OG\") with the metres it still runs. kind duct / tray draws a run for cables to lie in: cables whose points lie on it are counted in it and take its height. Never invent a route through walls the plan does not show — ask where the cable runs.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        cables: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          items: {
            type: "object",
            properties: CABLE_PROPERTIES,
            additionalProperties: false,
          },
        },
      },
      required: ["pageId", "cables"],
      additionalProperties: false,
    },
  },
  {
    name: "update_floorplan_cable",
    description: "Change a cable, duct or tray on a floorplan: course, way of laying, height, ends, reference (abgang or connectionId; clearReference removes it), own type and number, extra metres; for a duct or tray also width and name. Only what you pass changes. Returns it with its new length.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        cableId: { type: "string", description: "Id of a cable, duct or tray from list_floorplans / add_floorplan_cables." },
        clearReference: { type: "boolean" },
        ...CABLE_PROPERTIES,
      },
      required: ["pageId", "cableId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_floorplan_cable",
    description: "Remove a cable, duct or tray from a floorplan. What it pointed at (the Abgang, the connection) stays.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" }, cableId: { type: "string" } },
      required: ["pageId", "cableId"],
      additionalProperties: false,
    },
  },
  {
    name: "set_floorplan_storey",
    description: "Set which storey a floorplan shows and how high its rooms are. storey: 0 = ground floor, 1 = first floor, -1 = basement (unset, it is read from the plan's name: UG, EG, 1. OG). roomHeightM is the clear room height; cable lengths need it. slabM is the thickness of a floor slab for the whole project (default 0.3): a cable climbing one storey runs room height + slab. Ask the user for heights instead of guessing them.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        storey: { type: ["integer", "null"], description: "0 = ground floor, 1 = first floor, -1 = basement. null takes it off." },
        roomHeightM: { type: ["number", "null"], description: "Clear room height of this plan in metres. null takes it off." },
        slabM: { type: "number", description: "Thickness of a floor slab in metres, for the whole project." },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "set_floorplan_riser",
    description: "Set or change a riser point (Steigepunkt): the place where cables change storey. Without riserId a new point is set at xM / yM on this plan; it is named ST1, ST2 … and put on the plans of the storeys it reaches by itself (default: one below to one above; fromStorey / toStorey for a shaft through more). On those other plans it stands at the same place and is reported placed: false until it is moved to where it really is — call this again with that plan's pageId, the riserId and xM / yM. With riserId only what you pass changes. A cable runs to the point on each storey (add_floorplan_cables with toRiserId on one plan and fromRiserId on the next, same abgang or connectionId): the climb between the storeys is then counted into its length. Never invent where a riser is — ask the user.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        riserId: { type: "string", description: "Id of a riser point from list_floorplans → riserPoints. Left out, a new point is set." },
        xM: { type: "number", description: "Metres from the drawing area's top-left corner." },
        yM: { type: "number" },
        name: { type: "string", description: "Its name on every plan, e.g. \"ST1\"." },
        fromStorey: { type: "integer", description: "Lowest storey it reaches." },
        toStorey: { type: "integer", description: "Highest storey it reaches." },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_floorplan_riser",
    description: "Remove a riser point: from every plan, or with pageId only from that plan. Cables that end at it keep their course and lose the link.",
    inputSchema: {
      type: "object",
      properties: { riserId: { type: "string" }, pageId: { type: "string", description: "Only off this plan." } },
      required: ["riserId"],
      additionalProperties: false,
    },
  },
  {
    name: "detect_floorplan_rooms",
    description: "Read the rooms off a floorplan whose underlay is a vector PDF or a DXF: the architect's room labels (number, name, area, room height) and each room's outline from the wall layer. Takes the plan's walls along when it has none yet. Returns the rooms: check \"area\" means outline and stated area disagree by more than 5 %, \"double\" two labels in one outline, \"no-outline\" the walls do not close the room in; offered: true is a closed area without a label — name it with set_floorplan_room to make it a room, or remove it. Rooms changed before stay as they are. Tell the user what is to check instead of correcting outlines by guessing. Fails on scanned plans and images — there the rooms are drawn with set_floorplan_room.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" }, wallLayer: { type: "string", description: "Name of the layer the walls are on. Only needed when the result says wallLayer: null — then pick the wall layer from the layers it lists and call again." } },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "set_floorplan_room",
    description: "Make or change a room on a floorplan. Without roomId a new room is made from outline (corners in real-world metres from the drawing area's top-left corner) and name. With roomId only what you pass changes: number, name, heightM (the room's own clear height; null = the plan's applies), outline, checked: true to take a check mark off once the user has confirmed the room. What stands in a room is read off the positions — list_floorplans reports symbolIds per room. The room's height is what a cable drops from at a symbol in that room, and the cable pulling list and the outlet labels name the room. Never invent an outline the plan does not show.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        roomId: { type: "string", description: "Id of a room from list_floorplans → rooms. Left out, a new room is made." },
        number: { type: "string", description: "Room number, e.g. \"0.03\"." },
        name: { type: "string" },
        heightM: { type: ["number", "null"], description: "Clear room height in metres; null = the plan's room height applies." },
        outline: {
          type: "array",
          minItems: 3,
          items: { type: "object", properties: { xM: { type: "number" }, yM: { type: "number" } }, required: ["xM", "yM"], additionalProperties: false },
        },
        checked: { type: "boolean" },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_floorplan_room",
    description: "Remove a room from a floorplan. Symbols, cables and walls stay.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" }, roomId: { type: "string" } },
      required: ["pageId", "roomId"],
      additionalProperties: false,
    },
  },
  {
    name: "floorplan_rooms_to_schematic",
    description: "Make a room box on the schematic for every room of a floorplan that devices stand in, named like the room, and file those devices in it. A box of that name is used again. Only devices that are in no box yet, or in the plan's collecting box, are moved — what was filed by hand (a rack, another box) stays. One undo step. Call it once the rooms and the symbols are on the plan.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" } },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "set_floorplan_masks",
    description:
      "Replace the white covers laid over the architect's plan — the way to take its legend, revision table, notes or title block out of the print so ours stand alone. Rectangles are in PAPER millimetres from the sheet's top-left corner (the sheet has the plan's format; list_floorplans reports our legend's and drawing block's positions in the same units). Pass [] to remove all covers. Only use where the user wants parts of the original plan gone.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        masks: {
          type: "array",
          maxItems: 100,
          items: {
            type: "object",
            properties: {
              xMm: { type: "number" }, yMm: { type: "number" },
              wMm: { type: "number" }, hMm: { type: "number" },
              rotationDeg: { type: "number", description: "Clockwise rotation about the cover's center — an architect's title block is not always square to the sheet." },
              opacity: { type: "number", description: "0–1. Below 1 the cover fades what is under it instead of erasing it." },
              locked: { type: "boolean", description: "A locked cover ignores drag and resize on the sheet." },
            },
            required: ["xMm", "yMm", "wMm", "hMm"],
            additionalProperties: false,
          },
        },
      },
      required: ["pageId", "masks"],
      additionalProperties: false,
    },
  },
  {
    name: "list_floorplan_lines",
    description:
      "The amplifier lines of a loudspeaker plan with their load check. For each line: number, name, the amplifier channel feeding it (device, port), operating mode (lo-z / 70v / 100v), tap, how many speakers are placed on the plan and wired on the schematic, and the verdict — requested power, impedance, peak voltage/current, headroom in dB, what limits it (peak voltage, peak current, channel power, shared power, average power, minimum impedance) and a status ok / nearing / exceeds / no-data. Also lists every amplifier on the schematic with its channels, so you can wire lines with update_floorplan_line. The model follows the Bose PowerShareX Design Tool and works for any brand whose templates carry speakerLoad / ampLoad data.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string", description: "Floorplan page id from list_floorplans." } },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "get_floorplan_simulation",
    description:
      "Read a Simulationsplan (loudspeaker level map) in figures — a page whose list_floorplans entry has simulationOf. Returns what the map assumes (quantity, signal, listening height, energy or phase sum, reflections, room modes, reverberation, noise, air), every loudspeaker with position (metres), mounting height, aim, tilt, the power the map drives it with and where that comes from (tap, continuous rating, assumed 1 W), gain / delay / polarity / crossover, its state (in-map, hidden, no-acoustic-data) and its sensitivity per octave band; every listening area with mean / min / max level, share within ±3 dB, target and STI; every measuring point with its level per band. Pass points (xM, yM in metres, up to 50) to read the level at any other place. Levels are for pink noise at the stated drive — on a Lo-Z line that is the loudspeaker's continuous rating, i.e. the maximum, not an operating level. Read-only.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Page id of the Simulationsplan (list_floorplans: the entry with simulationOf)." },
        points: {
          type: "array",
          description: "Extra places to read the level at.",
          items: { type: "object", properties: { xM: { type: "number" }, yM: { type: "number" } }, required: ["xM", "yM"], additionalProperties: false },
        },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "sync_floorplan_lines",
    description:
      "Bind the plan's lines to the schematic: every amplifier channel (speaker-level output) that has speakers wired to it gets a line — existing bindings are kept, new channels take the next free number in amplifier / channel order — and every placed symbol whose device hangs on a channel moves to that channel's line and is numbered within it (4.1, 4.2 …). Run this after wiring the schematic; then list_floorplan_lines shows the load per line.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string" } },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "update_floorplan_line",
    description:
      "Change one amplifier line of a floorplan: wire it to an amplifier channel (ampDeviceId + ampPort — the port id or label of a speaker-level output; null for both unwires), set its operating mode (lo-z, 70v, 100v), the Hi-Z tap per speaker in watts (null = highest tap), a name for the legend's line table, or rename it (newLineNo — its symbols are relabelled). Only the properties you pass change. Returns the line with its load verdict. Mode, tap and bridged belong to the amplifier channel: on a line wired to a channel they are stored on the amplifier, and every plan showing that channel follows.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        lineNo: { type: "string", description: "The line as printed, e.g. \"4\" or \"SB\"." },
        newLineNo: { type: "string" },
        ampDeviceId: { type: ["string", "null"], description: "Amplifier device id from get_schematic / list_floorplan_lines." },
        ampPort: { type: ["string", "null"], description: "Speaker-level output port id or label, e.g. \"Speaker Out 3\"." },
        mode: { type: "string", enum: ["lo-z", "70v", "100v"] },
        tapW: { type: ["number", "null"], description: "Hi-Z tap per speaker in watts." },
        bridged: { type: "boolean", description: "Lo-Z only: the channel is bridged with the other one of its pair (1+2, 3+4) into one output — twice the voltage and power, minimum load doubled. The other channel must feed nothing." },
        name: { type: ["string", "null"] },
      },
      required: ["pageId", "lineNo"],
      additionalProperties: false,
    },
  },
  {
    name: "speaker_load_report",
    description:
      "Load check of every amplifier on the schematic, channel by channel, independent of any plan: speakers wired to each speaker-level output (following loop-through), requested power (2× continuous rating in Lo-Z, tap sum in 70/100 V), impedance, peak voltage and current, average power, per-limit headroom in dB and status ok / nearing (< +1 dB) / exceeds (< −2 dB), plus the amplifier's shared-supply totals. Pass pageId to judge channels in the modes / taps that plan's lines set. Channels or speakers without load data on their templates are reported as such — fill in speakerLoad / ampLoad on the device to get a verdict.",
    inputSchema: {
      type: "object",
      properties: { pageId: { type: "string", description: "Optional floorplan page whose line modes apply." } },
      additionalProperties: false,
    },
  },

  // --- FACE: layout (SPEC-schaltplan-layout.md) ----------------------------------------
  {
    name: "arrange_room",
    description:
      "Tidy one room: its devices (and rack boxes, as one block) go into columns by signal flow — a device feeding another stands left of it — on the grid, without overlap, then the room fits its content (its parents grow if needed). One undo step. Use after filling a room; then arrange_rooms if rooms now overlap, then check_layout. Only on the user's wish for a room they arranged by hand.",
    inputSchema: {
      type: "object",
      properties: {
        roomId: { type: "string", description: "The room to arrange." },
        margin: { type: "number", description: "Room for lines inside the room, px (16–160; default 32). Kept on the room for later fits. Raise it (64–96) when check_layout reports line_outside by this room." },
      },
      required: ["roomId"],
      additionalProperties: false,
    },
  },
  {
    name: "fit_room",
    description:
      "Resize a room to its content (grow or shrink, with a margin, on the grid) without moving anything; parent rooms grow if it no longer fits. Fixes 'outside' findings from check_layout.",
    inputSchema: {
      type: "object",
      properties: {
        roomId: { type: "string", description: "The room to fit." },
        margin: { type: "number", description: "Room for lines inside the room, px (16–160; default 32). Kept on the room for later fits. Raise it (64–96) when check_layout reports line_outside by this room." },
      },
      required: ["roomId"],
      additionalProperties: false,
    },
  },
  {
    name: "rename_room",
    description:
      "Rename a room. Use it to restructure a drawing by location: a room that holds one place's gear but is named after a trade (\"Netzwerk\") becomes the location (\"Technik\"). Nothing moves.",
    inputSchema: {
      type: "object",
      properties: {
        roomId: { type: "string", description: "The room to rename." },
        label: { type: "string", description: "The new name, e.g. the location." },
      },
      required: ["roomId", "label"],
      additionalProperties: false,
    },
  },
  {
    name: "dissolve_room",
    description:
      "Remove a room's frame and keep everything in it: devices and nested rooms stay where they are on the canvas, with their connections, and move into the room around it (or to the top level). One undo step. Use it to take apart trade rooms (\"Mikrofone\", \"Beschallung\") before putting the devices into their locations with place_device_in_room. Refused for a room the user locked, and for a rack box (it links the schematic to the rack elevation — arrange_room on it puts its gear side by side).",
    inputSchema: {
      type: "object",
      properties: { roomId: { type: "string", description: "The room to dissolve." } },
      required: ["roomId"],
      additionalProperties: false,
    },
  },
  {
    name: "render_schematic",
    description:
      "Look at the schematic: returns a PNG of the whole drawing or of one room (roomId). Use it after building or rearranging, together with check_layout, to see whether the drawing reads clearly — and show it to the user. For a large drawing, look at rooms one by one. Switches to the schematic page for the picture and back.",
    inputSchema: {
      type: "object",
      properties: {
        roomId: { type: "string", description: "Only this room (a location or rack box)." },
        maxSize: { type: "number", description: "Longest side in pixels, 300–4000 (default 1600)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "choose_port_sides",
    description:
      "Two-sided ports (network, serial — bidirectional) have a connection point on the left and on the right of the device. This turns each connection's ends to the side facing the other device (devices on top of each other, e.g. in a rack, meet on one side), so lines stop looping round devices. Connection ids stay; one undo step; pass-through ports (rear/front) are never changed. Call it after connecting and before route_connections. Connections with the user's own waypoints are only changed when named in connectionIds.",
    inputSchema: {
      type: "object",
      properties: { connectionIds: { type: "array", items: { type: "string" }, description: "Only these connections (default: all)." } },
      additionalProperties: false,
    },
  },
  {
    name: "renumber_ports",
    description:
      "Renumber a switch's ports (or any device with a row of like ports) in the order the connected devices stand on the sheet, top to bottom, and turn each line to the side facing its device — so the network lines run side by side into the switch instead of crossing. Only like ports swap (RJ45 with RJ45, SFP with SFP); management, console and USB ports stay; lines the user laid by hand keep their port. Connection ids stay; one undo step. Run it after arranging, before route_connections. The port numbers in the drawing change — say so to the user.",
    inputSchema: {
      type: "object",
      properties: { deviceId: { type: "string", description: "The switch (or patch panel) whose ports to renumber." } },
      required: ["deviceId"],
      additionalProperties: false,
    },
  },
  {
    name: "straighten_lines",
    description:
      "Move devices a little — up or down by whole grid steps, at most maxShift (default 64 px) — so lines whose ports face each other run straight instead of with a jog. The device with fewer connections moves (the camera to its encoder, not the switch); never onto another device or room, never out of its room, never bending a line that is straight already. Devices in a locked room stay (in a rack box they may move — the U positions live on the rack page); lines the user laid by hand are left alone. Works from the routed lines, re-routes and waits for the result. One undo step. Run it after route_connections, then check_layout.",
    inputSchema: {
      type: "object",
      properties: {
        roomId: { type: "string", description: "Only devices inside this location or area (default: the whole schematic)." },
        maxShift: { type: "number", description: "How far a device may move, px, 16–160 (default 64)." },
        waitMs: { type: "number", description: "How long to wait for the re-routed lines, ms (default 6000, max 15000)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "set_connection_path",
    description:
      "Lay one line yourself: the corner points (canvas coordinates, snapped to the 16 px grid) it passes on its way from port to port, in order. Where two points are not on one line the corner is added (horizontal first). Between two points the line runs exactly straight, unless that straight runs into a device or a name — then the router goes round it there, so lead the points through free gaps. From the port to the first point and from the last point to the port the router lays the short piece. The editor and route_connections keep this path, as if drawn by hand. Use it as a last resort for a line check_layout still reports (line_outside, over_text, crosses_device) after choose_port_sides, margins and route_connections — get_schematic gives every device and room its canvas rectangle (canvas: x, y, width, height), so lead the line through the gaps between locations and areas; look with render_schematic afterwards. An empty list gives the line back to the auto-routing. One undo step.",
    inputSchema: {
      type: "object",
      properties: {
        connectionId: { type: "string", description: "The connection to lay." },
        waypoints: {
          type: "array",
          maxItems: 50,
          items: { type: "object", properties: { x: { type: "number" }, y: { type: "number" } }, required: ["x", "y"], additionalProperties: false },
          description: "Points on the canvas, in order from source to target; [] = back to auto-routing.",
        },
      },
      required: ["connectionId", "waypoints"],
      additionalProperties: false,
    },
  },
  {
    name: "arrange_rooms",
    description:
      "Lay the top-level rooms (locations) out in rows, left to right, without overlap and on the grid; everything inside moves along. One undo step. Use after arrange_room has grown or shrunk rooms, or when check_layout reports room_overlap. order: room ids in the wanted order (e.g. along the signal path or the building); the rest follow.",
    inputSchema: {
      type: "object",
      properties: {
        order: { type: "array", items: { type: "string" }, description: "Top-level room ids, wanted order." },
        gap: { type: "number", description: "Gap between the locations, px (32–480; default 96) — a channel for lines between them." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "route_connections",
    description:
      "Lay the lines with the editor's auto-routing (switches it on) and wait for the result. Connections the user laid by hand keep their waypoints unless named in connectionIds — name them only when the user wants them re-laid. Lines keep off room frames and out of rooms that hold neither of their devices. Use after arranging, then straighten_lines and check_layout.",
    inputSchema: {
      type: "object",
      properties: {
        connectionIds: { type: "array", items: { type: "string" }, description: "Only these connections, re-laid from scratch." },
        waitMs: { type: "number", description: "How long to wait for the new routes (ms, default 4000)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "add_rack_to_room",
    description:
      "Add a rack or wall cabinet to a location: creates the rack in the rack elevation (U layout, on the shared rack page) AND a rack box inside the location on the schematic, linked to each other. Then mount devices with place_device_in_rack — each lands in the elevation and in the box. Use for every rack/cabinet (e.g. a wall-mount enclosure in the estimate).",
    inputSchema: {
      type: "object",
      properties: {
        roomId: { type: "string", description: "The location (room) the rack stands in." },
        name: { type: "string", description: "Rack name, e.g. 'Wandschrank Technik'." },
        heightU: { type: "number", description: "Rack height in U." },
        rackType: { type: "string", enum: ["floor-19", "wall-mount", "desktop", "open-2post", "open-4post"], description: "Default floor-19." },
        x: { type: "number", description: "Box position inside the location (default 16)." },
        y: { type: "number", description: "Box position inside the location (default 48)." },
      },
      required: ["roomId", "name", "heightU"],
      additionalProperties: false,
    },
  },
  {
    name: "check_layout",
    description:
      "Check how clean the drawing is, without changing anything: devices on top of each other (overlap), devices or rack boxes sticking out of their room (outside), rooms overlapping (room_overlap), devices off the grid (off_grid), lines running through a device (crosses_device), lines taking a detour (detour), crossing lines (crossings), lines leaving the drawing — the frame around all locations (line_outside, naming the location they pass), lines over a location's name or a note (over_text), lines running along a location's or area's frame (on_frame), lines through a location or area that holds neither of their devices (through_room — put the two locations side by side), and connections not routed yet (unrouted). Each finding names the ids involved and what to do. Run it after building or changing a schematic and fix overlap/outside/room_overlap before reporting back; clean = true means nothing to fix in the layout. Once the drawing has a VLAN table, the result also carries network: the network checks (stufe fehler/warnung, code, text, nodeId/portId/vlanKey) — port without VLAN, Dante/JAP in the wrong VLAN, a VLAN missing on an uplink trunk, subnets, IGMP querier, PoE reserve, JAP load and AMP switches; only without roomId.",
    inputSchema: {
      type: "object",
      properties: { roomId: { type: "string", description: "Only check this room and what is inside it." } },
      additionalProperties: false,
    },
  },

  // --- FACE: drawings stored on Odoo projects (SPEC-cloud-bridge.md) ---------------------
  {
    name: "get_editor_status",
    description:
      "Who is signed in with Odoo in the editor tab, which schematic is open, and — if it is a drawing from an Odoo project — its drawingId, name, project, whether this tab may edit it or only read it (and who edits it), who else has it open, and whether it has unsaved changes. Call this first when the user talks about Odoo drawings or saving.",
    inputSchema: noArgs,
  },
  {
    name: "open_odoo_drawing",
    description:
      "Open a drawing stored on an Odoo project in the editor tab and take it for editing (if someone else edits it, it opens read-only and get_editor_status says who). Refuses when the tab holds unsaved work — unsaved changes of an open Odoo drawing, or a schematic that is not in Odoo at all — and says how to keep it; pass discardChanges: true ONLY when the user said to throw that work away.",
    inputSchema: {
      type: "object",
      properties: {
        drawingId: { type: "number", description: "The drawing's id (from the Odoo connector's schaltplan_zeichnungen, or get_editor_status)." },
        discardChanges: { type: "boolean", description: "Throw away unsaved work in the tab. Only on the user's explicit wish." },
      },
      required: ["drawingId"],
      additionalProperties: false,
    },
  },
  {
    name: "save_odoo_drawing",
    description:
      "Save the open Odoo drawing back to its project (overwrites the stored version; Odoo keeps no history). Only save when the user asked for it. Refuses when someone else edits the drawing, or when someone saved it after it was opened here — then report who and when, and pass force: true ONLY if the user explicitly wants their version stored over that one. For a schematic that is not an Odoo drawing yet, use new_odoo_drawing with keepContent: true.",
    inputSchema: {
      type: "object",
      properties: {
        force: { type: "boolean", description: "Overwrite a version someone saved in between. Only on the user's explicit wish." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "new_odoo_drawing",
    description:
      "Create a new drawing on an Odoo project and open it for editing. By default it starts empty (refused when the tab holds unsaved work, unless discardChanges: true on the user's explicit wish); with keepContent: true the schematic now on the canvas is stored as the new drawing — the way to put work into Odoo. Fails if the project already has a drawing of that name.",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "number", description: "The Odoo project id (project.project)." },
        name: { type: "string", description: "Name of the drawing, e.g. \"Beschallung EG\"." },
        keepContent: { type: "boolean", description: "Store the current canvas as this drawing instead of starting empty." },
        discardChanges: { type: "boolean", description: "Start empty even though the tab holds unsaved work. Only on the user's explicit wish." },
      },
      required: ["projectId", "name"],
      additionalProperties: false,
    },
  },


  // --- FACE: device templates (SPEC-device-template.md) ------------------------------------
  {
    name: "get_device_template",
    description:
      "Read a device template in full — ports with their ids, load / detector / microphone data — plus where it lives (odoo = the central library every colleague shares, browser = only this browser, library = built-in or community, read-only), its version and its Odoo product. Call it before update_device_template and pass the version on as baseVersion.",
    inputSchema: {
      type: "object",
      properties: { templateId: { type: "string", description: "From search_templates." } },
      required: ["templateId"],
      additionalProperties: false,
    },
  },
  {
    name: "create_device_template",
    description:
      "Create a device template when search_templates finds nothing that fits. Prefer deriving from a related device with baseTemplateId: its slots, load data and plan symbol carry over and you replace only what differs (ports, when given, replace the base's completely). Before calling, tell the user the ports and datasheet figures in one sentence — never guess them. Signed in, the template goes into the central library in Odoo for everyone (stored: odoo); otherwise into this browser (stored: browser). A template with the same maker and model is refused with the existing templateId unless allowDuplicate is true. Unknown fields and values out of range are refused with a sentence naming them. Returns templateId and the template's ports. A placed device gets its own port ids — after add_device read them with get_device before connect_devices.",
    inputSchema: {
      type: "object",
      properties: {
        baseTemplateId: { type: "string", description: "Template to derive from (search_templates). Without it, deviceType and ports are required." },
        label: { type: "string", description: "Name shown in the library and on the device, 1–120 characters." },
        deviceType: { type: "string", description: "A device type of the app (e.g. amplifier, speaker, switch, motion-detector, ceiling-microphone). An unknown one is refused with the closest matches." },
        manufacturer: { type: "string" },
        modelNumber: { type: "string" },
        shortName: { type: "string" },
        ports: {
          type: "array",
          maxItems: 256,
          description: "The device's ports, 1–256. Ask for or read them from the datasheet — never guess.",
          items: PORT_ITEM,
        },
        powerDrawW: { type: "number" },
        poeBudgetW: { type: "number" },
        poeDrawW: { type: "number" },
        unitCost: { type: "number" },
        heightMm: { type: "number" },
        widthMm: { type: "number" },
        depthMm: { type: "number" },
        weightKg: { type: "number" },
        voltage: { type: "string" },
        installCable: { type: "string", description: "Fixed install cable as on a plan legend, e.g. \"Kabel aus Decke: 2x2,5 mm²\"." },
        installNotes: { type: "string" },
        referenceUrl: { type: "string", description: "https link to the datasheet or product page." },
        imageUrl: { type: "string", description: "https link to a product image." },
        searchTerms: { type: "array", items: { type: "string" }, maxItems: 20 },
        speakerLoad: {
          type: ["object", "null"],
          description: "Loudspeaker: impedanceOhm (2–64), rmsPowerW, tapsW (70/100 V transformer taps, highest first), profile FR/LF/MF/HF/SW. From the datasheet.",
        },
        ampLoad: {
          type: ["object", "null"],
          description: "Amplifier: channels, ratedW { ohm2, ohm4, ohm8, v70, v100 } per channel, totalRatedW, maxBurstPerChannelW, maxBurstTotalW, maxAvgTotalW, peakVoltageV, peakCurrentA, minImpedanceOhm, hiZBridgesPairs. From the datasheet.",
        },
        detection: {
          type: ["object", "null"],
          description: "Detector reach: shape sector | circle | rect, rangeM (0.5–200); a sector needs apertureDeg, a corridor (rect) widthM. From the datasheet.",
        },
        cameraLens: {
          type: ["object", "null"],
          description: "Camera with a fixed lens (no zoom, no varifocal): hfovDeg (horizontal field of view), megapixels, aspectRatio (width ÷ height, default 16:9). From the datasheet; leave out for a zoom camera. The plan then holds angle and sensor fixed.",
        },
        micCoverage: {
          type: ["object", "null"],
          description: "Ceiling microphone: areaM { w, d } (0.5–30 m), minSideM, fixed, maxAreas, dedicatedAreaM, maxTalkerDistanceM, maxMountHeightM.",
        },
        verteiler: {
          type: ["object", "null"],
          description: "DIN-rail device as the Verteilerplan (distribution board diagram) draws it: teBreite (width in TE/SU, 0.5–48) and klemmen [{ name as printed (\"A\", \"A'\", \"L\", \"Bus+\"), seite oben | unten, pos (place from the left, 1-based), funktion L | N | PE | kanal-ein | kanal-aus | bus+ | bus- | eingang | sonstiges, kanal for channel terminals }], kanaele [{ nr, art schliesser | wechsler | dimmer | jalousie | eingang }]. From the datasheet's terminal diagram or the manufacturer's CAD front view; every channel terminal names a channel in kanaele.",
        },
        klemme: {
          type: ["object", "null"],
          description: "Terminal block or accessory as the Aufbauplan (distribution board layout) places and counts it: art klemme | einspeisung | abschlussplatte | halteplatte | endwinkel | querbruecke | sammelschiene | markierer, serien (systems it belongs to or fits, e.g. [\"AITB 2.5 BB\"]), breiteMm (width on the rail, off the datasheet — never guessed; if unknown, say why under klaerung), etagen (levels in the order of the type name, L | N | NT | PE, NT = N over a disconnect slide to the busbar; required for klemme and einspeisung), querschnittMm2, sammelschiene (busbar shaft), pole and rasterMm (cross-connector), laengeMm (busbar), bestellNr (maker's order number), vpe (pieces per pack), ansicht (front view off the maker's CAD file, same shape as verteiler.ansicht; width must match breiteMm), schieneMm (mm from the view's top edge to the DIN rail's middle, read off the side view's foot; needs ansicht).",
        },
        productId: { type: "number", description: "Odoo product (product.product id) to link the template to — find it with the Odoo connector's search_records; only when maker and model match or the user says so." },
        allowDuplicate: { type: "boolean", description: "Create even though a template with this maker and model exists — only when the user wants a second one." },
      },
      required: ["label"],
      additionalProperties: false,
    },
  },
  {
    name: "update_devices_from_template",
    description:
      "Bring devices already on the schematic up to their template's current definition — e.g. after a library model gained a port. Pass templateId (every device placed from it) or deviceIds (their templates, and so every instance of those). Ports the template added appear, factual data (manufacturer, model, dimensions, power) is refreshed, connections stay on their ports; a port the template dropped is kept while a connection still uses it, removed otherwise. Per-device overrides (label, notes) stay. The answer lists per device the ports added, removed and kept for a connection. Undo in the editor reverts it.",
    inputSchema: {
      type: "object",
      properties: {
        templateId: { type: "string", description: "Template id (get_device / search_templates)." },
        deviceIds: { type: "array", items: { type: "string" }, maxItems: 100, description: "Device ids from list_devices." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "update_device_template",
    description:
      "Change an own device template — in the central library in Odoo (needs baseVersion from get_device_template; refused if someone changed it since, then read again) or one only this browser has. Only the fields you pass change; a load / detector / microphone block is replaced whole and null removes it. ports is the new complete list: an entry with the id of an existing port changes only what it names, one without id is a new port, existing ports you leave out are removed — the answer lists addedPorts and removedPorts and whether a removed port is wired in the open drawing. productId links the template to an Odoo product (null unlinks) without changing its version. Built-in and community templates cannot be changed — derive with create_device_template instead. Devices already placed keep the old version; the editor shows them as out of date. Tell the user when other drawings may use the template.",
    inputSchema: {
      type: "object",
      properties: {
        templateId: { type: "string" },
        baseVersion: { type: "number", description: "The version get_device_template returned. Required for templates in the central library." },
        label: { type: "string", description: "Name shown in the library and on the device, 1–120 characters." },
        deviceType: { type: "string", description: "A device type of the app (e.g. amplifier, speaker, switch, motion-detector, ceiling-microphone). An unknown one is refused with the closest matches." },
        manufacturer: { type: "string" },
        modelNumber: { type: "string" },
        shortName: { type: "string" },
        ports: {
          type: "array",
          maxItems: 256,
          description: "The device's ports, 1–256. Ask for or read them from the datasheet — never guess.",
          items: PORT_ITEM,
        },
        powerDrawW: { type: "number" },
        poeBudgetW: { type: "number" },
        poeDrawW: { type: "number" },
        unitCost: { type: "number" },
        heightMm: { type: "number" },
        widthMm: { type: "number" },
        depthMm: { type: "number" },
        weightKg: { type: "number" },
        voltage: { type: "string" },
        installCable: { type: "string", description: "Fixed install cable as on a plan legend, e.g. \"Kabel aus Decke: 2x2,5 mm²\"." },
        installNotes: { type: "string" },
        referenceUrl: { type: "string", description: "https link to the datasheet or product page." },
        imageUrl: { type: "string", description: "https link to a product image." },
        searchTerms: { type: "array", items: { type: "string" }, maxItems: 20 },
        speakerLoad: {
          type: ["object", "null"],
          description: "Loudspeaker: impedanceOhm (2–64), rmsPowerW, tapsW (70/100 V transformer taps, highest first), profile FR/LF/MF/HF/SW. From the datasheet.",
        },
        ampLoad: {
          type: ["object", "null"],
          description: "Amplifier: channels, ratedW { ohm2, ohm4, ohm8, v70, v100 } per channel, totalRatedW, maxBurstPerChannelW, maxBurstTotalW, maxAvgTotalW, peakVoltageV, peakCurrentA, minImpedanceOhm, hiZBridgesPairs. From the datasheet.",
        },
        detection: {
          type: ["object", "null"],
          description: "Detector reach: shape sector | circle | rect, rangeM (0.5–200); a sector needs apertureDeg, a corridor (rect) widthM. From the datasheet.",
        },
        cameraLens: {
          type: ["object", "null"],
          description: "Camera with a fixed lens (no zoom, no varifocal): hfovDeg (horizontal field of view), megapixels, aspectRatio (width ÷ height, default 16:9). From the datasheet; leave out for a zoom camera. The plan then holds angle and sensor fixed.",
        },
        micCoverage: {
          type: ["object", "null"],
          description: "Ceiling microphone: areaM { w, d } (0.5–30 m), minSideM, fixed, maxAreas, dedicatedAreaM, maxTalkerDistanceM, maxMountHeightM.",
        },
        verteiler: {
          type: ["object", "null"],
          description: "DIN-rail device as the Verteilerplan (distribution board diagram) draws it: teBreite (width in TE/SU, 0.5–48) and klemmen [{ name as printed (\"A\", \"A'\", \"L\", \"Bus+\"), seite oben | unten, pos (place from the left, 1-based), funktion L | N | PE | kanal-ein | kanal-aus | bus+ | bus- | eingang | sonstiges, kanal for channel terminals }], kanaele [{ nr, art schliesser | wechsler | dimmer | jalousie | eingang }]. From the datasheet's terminal diagram or the manufacturer's CAD front view; every channel terminal names a channel in kanaele.",
        },
        klemme: {
          type: ["object", "null"],
          description: "Terminal block or accessory as the Aufbauplan (distribution board layout) places and counts it: art klemme | einspeisung | abschlussplatte | halteplatte | endwinkel | querbruecke | sammelschiene | markierer, serien (systems it belongs to or fits, e.g. [\"AITB 2.5 BB\"]), breiteMm (width on the rail, off the datasheet — never guessed; if unknown, say why under klaerung), etagen (levels in the order of the type name, L | N | NT | PE, NT = N over a disconnect slide to the busbar; required for klemme and einspeisung), querschnittMm2, sammelschiene (busbar shaft), pole and rasterMm (cross-connector), laengeMm (busbar), bestellNr (maker's order number), vpe (pieces per pack), ansicht (front view off the maker's CAD file, same shape as verteiler.ansicht; width must match breiteMm), schieneMm (mm from the view's top edge to the DIN rail's middle, read off the side view's foot; needs ansicht).",
        },
        productId: { type: ["number", "null"], description: "Odoo product (product.product id) to link the template to — find it with the Odoo connector's search_records; only when maker and model match or the user says so." },
      },
      required: ["templateId"],
      additionalProperties: false,
    },
  },
  // ── Verteiler (distribution boards, SPEC-verteiler-mcp.md) ────────────
  {
    name: "list_verteiler",
    description:
      "List the Verteiler pages — the documentation of an electrical distribution board (Verteilerplan with terminal strips, Aufbauplan, lists). For each page: title block, Einspeisung (netzform, leiter, feed cable, upstream fuse), the elements as a tree from the Einspeisung (elementId, derived Kennzeichen such as -Q1 / -F1.3 and whether it is fixed by hand, art, pole, phase, protection as text plus the raw kennwerte, bezeichnung, library template for DIN-rail devices, KNX channels) with their outgoing cables (abgangId, ziel, terminal strip, terminals, cable, length), the KNX lines, the enclosure and rails (standard: true = nothing set up, the plan proposes 4 rails of 12 TE) and the findings of the check (art fehler = wrong, hinweis = planning hint). Pass pageId for one page. Call this first to get the pageId / elementId / abgangId values the other Verteiler tools need.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Only this Verteiler page." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create_verteiler",
    description:
      "Create a Verteiler page (A4 landscape, all-pole, cover sheet, TN-S L1L2L3NPE unless given) and return its summary. Then add the elements with add_verteiler_elements: LS, FI, FI/LS, fuses, main switch, surge protection and meter are built-in kinds (art) — they need no library template.",
    inputSchema: {
      type: "object",
      properties: {
        label: { type: "string", description: "Tab name, e.g. \"UV Küche\" or \"HV Erdgeschoss\"." },
        ...VERTEILER_KOPF,
      },
      required: ["label"],
      additionalProperties: false,
    },
  },
  {
    name: "update_verteiler",
    description:
      "Change the head of a Verteiler page: name, title block, all-pole or single-line, paper, cover sheet, Einspeisung (merged: only the fields given change), KNX lines (replaced as a whole), enclosure and rails for the Aufbauplan (devices placed by hand stay), which lists follow the plan in the PDF. Elements are changed with the *_verteiler_element tools.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Verteiler page id from list_verteiler." },
        label: { type: "string" },
        ...VERTEILER_KOPF,
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
  {
    name: "add_verteiler_elements",
    description:
      "Add elements to a Verteiler behind one feeder (default the Einspeisung), several at once, each checked on its own (per-item results; a wrong entry leaves the rest standing). Nest with children: an FI with its LS, an LS with the actuator it feeds, in one call. art is the kind: sicherung (fuse/Vorsicherung), ls (MCB), fi (RCD), fils (RCBO), sls (selective main breaker), hauptschalter, spd (surge protection), zaehler (meter), schuetz (contactor), aktor (KNX/Shelly actuator with channels), schalter, stromstoss (impulse relay), zeitschalter (timer), netzteil (power supply, e.g. KNX), sonstiges. LS, FI, FI/LS, fuses, SLS, main switch, SPD and meter are built in — they never take a templateId. Only DIN-rail devices (aktor, netzteil, zeitschalter, stromstoss, schuetz, sonstiges) may name a library template with a terminal layout (search_templates); its width, maker, model and channels then come from the template. Kennzeichen (-Q1, -F1.1 …) are derived in plan order — leave kennzeichen out unless the board is labelled otherwise. A cable (abgang) without klemmen takes the next free terminals of its strip (default the strip used last, else -X1) and, without leitung, NYM-J 3×1.5 (5×1.5 behind three poles) like the editor. Never guess ratings or widths: what is not known stays empty, or set stufe \"?\" (A = read off, P = plausibly derived).",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Verteiler page id from list_verteiler." },
        parent: { type: "string", description: "Feeder: an elementId or Kennzeichen (\"-Q1\") from list_verteiler, or \"einspeisung\" (default)." },
        index: { type: "number", description: "Position among the feeder's children, 0-based; default at the end." },
        elements: { type: "array", minItems: 1, maxItems: 100, items: VERTEILER_ELEMENT, description: "At most 100 elements per call, children included." },
      },
      required: ["pageId", "elements"],
      additionalProperties: false,
    },
  },
  {
    name: "update_verteiler_element",
    description:
      "Change one element of a Verteiler, or move it with everything behind it (parent, index). Only the fields given change; null clears phase, kennzeichen (back to derived), templateId (drawn as a symbol again), teBreite, system, stufe. kennwerte replaces the element's ratings as a whole. abgaenge replaces the element's cables in the order given: an entry with abgangId keeps and changes that cable (floor-plan symbols stay linked), one without is a new cable on the next free terminals; cables not named are removed. kanaele changes the named channels of an aktor (bezeichnung, ga, and their cables the same way as abgaenge); other channels stay. The same rule as on adding: LS, FI and the other built-in kinds take no templateId.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Verteiler page id from list_verteiler." },
        elementId: { type: "string", description: "elementId or Kennzeichen (\"-F1.3\") from list_verteiler." },
        parent: { type: "string", description: "Move behind this feeder: elementId, Kennzeichen or \"einspeisung\"." },
        index: { type: "number", description: "Position among the feeder's children, 0-based." },
        art: VERTEILER_ELEMENT_PROPS.art,
        pole: VERTEILER_ELEMENT_PROPS.pole,
        phase: { type: ["string", "null"], enum: ["L1", "L2", "L3", null] },
        kennwerte: VERTEILER_ELEMENT_PROPS.kennwerte,
        bezeichnung: { type: "string" },
        system: { type: ["string", "null"], enum: ["knx", "shelly", "sonstiges", null] },
        kennzeichen: { type: ["string", "null"] },
        templateId: { type: ["string", "null"] },
        hersteller: { type: "string" },
        artikel: { type: "string" },
        teBreite: { type: ["number", "null"] },
        stufe: { type: ["string", "null"], enum: ["A", "P", "?", null] },
        abgaenge: { type: "array", items: VERTEILER_ABGANG_MIT_ID },
        kanaele: {
          type: "array",
          items: {
            type: "object",
            properties: {
              nr: { type: "string" },
              bezeichnung: { type: "string" },
              ga: { type: "string" },
              abgaenge: { type: "array", items: VERTEILER_ABGANG_MIT_ID },
            },
            required: ["nr"],
            additionalProperties: false,
          },
        },
      },
      required: ["pageId", "elementId"],
      additionalProperties: false,
    },
  },
  {
    name: "remove_verteiler_element",
    description: "Remove one element of a Verteiler and everything it feeds, with their cables. Floor-plan symbols linked to those cables lose the link (list_verteiler and the floor plan's check name them).",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Verteiler page id from list_verteiler." },
        elementId: { type: "string", description: "elementId or Kennzeichen from list_verteiler." },
      },
      required: ["pageId", "elementId"],
      additionalProperties: false,
    },
  },
  {
    name: "clear_verteiler",
    description: "Empty a Verteiler to build it anew: removes all elements with their cables, the KNX lines, the notes on the sheets and the hand adjustments of the drawing. The page, its title block and revisions, the Einspeisung and the enclosure with its rails stay. One undo step; tell the user before you clear a board that has content.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string", description: "Verteiler page id from list_verteiler." },
      },
      required: ["pageId"],
      additionalProperties: false,
    },
  },
];
