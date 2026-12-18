/**
 * Companion guidance for the EasySchematic MCP server.
 *
 * Two things ship here, both available to ANY paired MCP client (Claude Desktop,
 * claude.ai, Claude Code) — not just Claude Code:
 *   - SERVER_INSTRUCTIONS: a short always-on overview surfaced at initialize time.
 *   - PROMPTS / getPrompt: named, parameterized playbooks for the common
 *     multi-step jobs, so the assistant follows the right tool order instead of
 *     rediscovering it each time.
 *
 * The playbooks reference the real tool names and stay inside their documented
 * contracts (see tools.ts). User-facing text uses AV terms: Device, Connection, Port.
 */
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import type { GetPromptResult, Prompt } from "@modelcontextprotocol/sdk/types.js";

export const SERVER_INSTRUCTIONS = `EasySchematic lets you read and edit an AV signal-flow schematic live in the user's editor. The boxes are Devices, the links between their Ports are Connections — always use those AV terms with the user (never node/edge/handle).

Golden rules:
- Call get_schematic first to see what already exists before you change anything.
- Use search_templates to get a templateId before adding a Device — never invent ids.
- Prefer the batch tools (add_devices, connect_devices_batch, install_card_batch, place_device_in_rack_batch) over repeated single calls; each reports per-item success so you can retry only what failed.
- Re-read get_device after a structural change (e.g. installing a card) before wiring the new Ports.

- Floorplans are scaled plan drawings: positions there are real-world METRES from the drawing area's corner, never canvas pixels. The architect's drawing (underlay) is imported and calibrated by the user in the editor — you fill in groups, symbols, legend text, the drawing block and notes.

FACE — layout: a schematic is organised by location (rooms are physical places; inside them areas where gear sits together, and rack boxes with the gear side by side), never by trade. Nothing overlaps; no line runs outside the drawing, over text, along a frame or through a location or area that holds neither of its devices. Connect before arranging; arrange (areas, racks, locations with margin, arrange_rooms with gap — locations that are wired together side by side); then renumber_ports on the switch, choose_port_sides, route_connections, straighten_lines, check_layout (at most three rounds), render_schematic — and look at the picture before reporting. The "build-schematic" playbook has the steps.

FACE — drawings on Odoo projects: call get_editor_status first to see what is open and whether this tab may edit it. open_odoo_drawing, new_odoo_drawing and save_odoo_drawing never throw away unsaved work or overwrite a newer version on their own: when one refuses, tell the user why and ask. Pass discardChanges: true or force: true only after the user said so. Save only when the user asks.

FACE — own devices: when search_templates finds no fitting Device, create one with create_device_template (preferably derived from a similar template via baseTemplateId); read it with get_device_template before changing it with update_device_template. Signed in, templates are stored centrally in Odoo and every colleague sees them. Name the ports and datasheet values before you write, never guess them. The "device-template" playbook has the steps.

FACE — Verteiler: distribution boards have their own pages (list_verteiler, create_verteiler, update_verteiler, add_verteiler_elements, update_verteiler_element, remove_verteiler_element, clear_verteiler). LS, FI, FI/LS, fuses, main switch, SPD and meter are built-in kinds with pole and ratings — they need no library template; only DIN-rail devices with their own terminals (KNX actuators, power supplies) may take one. Never guess ratings or widths. The "verteiler" playbook has the steps.

Six prompts hold step-by-step playbooks: "build-schematic" (lay out and wire a system), "rack-elevation" (build and populate a rack), "modular-chassis" (fit cards into a chassis), "floorplan" (annotate an architect's plan with device symbols, legend and drawing block), "device-template" (create or change an own Device template), and "verteiler" (document an electrical distribution board).`;

/** Definitions returned by the prompts/list handler. */
export const PROMPTS: Prompt[] = [
  {
    name: "build-schematic",
    description: "Playbook for laying out and wiring an AV system by location, with racks (get_schematic → locations and racks → add_devices → arrange → connect → route → check_layout → render_schematic).",
    arguments: [
      { name: "brief", description: "What to build, in plain words (e.g. 'a huddle room: laptop to a 4K display via a switcher').", required: false },
    ],
  },
  {
    name: "rack-elevation",
    description: "Playbook for creating and populating an equipment rack elevation (list_racks → create_rack → place_device_in_rack_batch).",
    arguments: [
      { name: "rack", description: "What rack to build and what to mount in it (e.g. 'a 24U rack with the amp, switcher and matrix').", required: false },
    ],
  },
  {
    name: "modular-chassis",
    description: "Playbook for fitting expansion cards into a modular device's slots (get_device → list_slot_cards → install_card_batch).",
    arguments: [
      { name: "chassis", description: "Which chassis to configure and which cards to fit (e.g. 'fill the DM matrix with 4 HDMI input cards').", required: false },
    ],
  },
  {
    name: "device-template",
    description: "Playbook for creating or changing an own Device template (search_templates → get_device_template → create_device_template with baseTemplateId, or update_device_template with baseVersion).",
    arguments: [
      { name: "device", description: "Which device to describe or what to change (e.g. 'Ajax MotionCam Outdoor, reach 15 m, 90°' or 'add a second Dante port to our amp').", required: false },
    ],
  },
  {
    name: "floorplan",
    description: "Playbook for turning an architect's plan into an installation drawing (list_floorplans → search_plan_symbols → add_floorplan_group → place_floorplan_symbols → sync_floorplan_lines → set_floorplan_legend → set_floorplan_drawing_block → add_floorplan_notes).",
    arguments: [
      { name: "plan", description: "What to draw and for whom (e.g. 'loudspeaker layout ground floor, 12 ceiling speakers and 2 subs, German legend, revision A today').", required: false },
    ],
  },
  {
    name: "verteiler",
    description: "Playbook for documenting an electrical distribution board (list_verteiler → create_verteiler / update_verteiler → add_verteiler_elements with children → update_verteiler_element → list_verteiler and its findings).",
    arguments: [
      { name: "board", description: "Which board and what is in it (e.g. 'UV Küche: FI 40/30 A with 6 × LS B16, KNX power supply behind its own LS' or 'from the photos in the chat').", required: false },
    ],
  },
];

const BUILD_SCHEMATIC = `You are building or extending an AV signal-flow schematic in EasySchematic through the live MCP bridge. FACE draws by LOCATION, and the drawing must read like the building:
- Every top-level room is a physical place (chapel, sacristy, technical room, church, meeting room 2.04 …). Never group by trade or by cost-estimate section ("microphones", "network", "PA") — those are not places.
- Inside a location, every spot where gear physically sits together is its own AREA — a nested room: the camera position (camera + its encoder), the floor box at the altar (BYOD + its encoder), the ceiling (loudspeakers, access point), the sacristy wall (projector + its decoder), the display on its trolley (display + decoder + video bar). Areas keep visible distance from each other, so the drawing shows where things are.
- Racks and wall cabinets are boxes inside their location, linked to a rack elevation. In the box the gear stands side by side by signal flow (the U order is shown in the rack elevation, not in the box). Never dissolve a rack box to change how it looks — arrange_room on it.
- No line runs outside the drawing (the frame around all locations) or over text (a location's or area's name, a note). No line runs along a frame or through a location or area that holds neither of its devices (Jean-Luc, 22.11.) — route_connections keeps to this by itself; the arrangement has to let it. Nothing overlaps.

Work in this order:

1. Call get_schematic FIRST to see what exists. Never assume an empty canvas.
2. Settle locations, areas and racks: which places, which spot in each place, which device stands where, which cabinet holds which gear. Take them from the conversation and the project — you usually know; ask only for what you cannot know. If the existing drawing is grouped by trade, restructure it instead of starting over: rename_room for a room that already is one place, dissolve_room for trade rooms (the devices stay, with their connections), then move each device to its area.
3. Find each Device with search_templates and use the templateId it returns — never invent one. Add Devices with add_devices (the batch tool).
4. Create the locations with create_room (size does not matter — they are fitted later), then each area inside its location with create_room and parentRoomId. For every rack or wall cabinet call add_rack_to_room (box in the location AND rack elevation, linked) and put the 19" gear in with place_device_in_rack (rackId, uPosition from the bottom). Everything else goes into its area with place_device_in_room.
5. Connect with connect_devices_batch — BEFORE arranging: arranging sorts by signal flow, which comes from the connections. For two-sided Ports give the face: bidirectional "in"/"out", passthrough "rear"/"front". Read the per-item results and retry only the failures; re-read get_device after a structural change such as installing a card.
6. Arrange from the inside out: arrange_room for every area and every rack box (gear side by side by signal flow), then arrange_room for every location with margin 64 (its areas as blocks with room between them for lines), then arrange_rooms once with gap 128. Pass order with the sources first (church, camera, floor box, microphones), then the technical room, then the outputs (projector, display, loudspeakers, house TV) — so the signal reads left to right. A location wired straight to the technical room (the church's fibre to the switch) stands next to it, never with another location in between. After a later place_device_in_rack, arrange_room the rack box again.
7. Now that everything stands where it will stay: renumber_ports on each switch, so its ports follow the sheet and the network lines run side by side into it instead of crossing (Jean-Luc agreed, 21.11.; say in your summary that the port numbers changed). Then choose_port_sides, so every network or serial line leaves on the side facing its counterpart (run it again after any later re-arranging). Then route_connections, then straighten_lines (it moves devices up or down a grid step or two so lines whose ports face each other run straight, and re-routes), then check_layout. Fix and check again, at most three rounds: through_room → arrange_rooms with an order that puts the two locations it names side by side (or arrange_room the location around an area it crosses); line_outside, over_text or on_frame → raise the margin of the location it names to 96 or the gap to 160, once, and re-arrange (bigger margins only bloat the drawing with empty space); overlap/outside → arrange_room or fit_room; room_overlap → arrange_rooms; no_room → put the device into its area; then renumber_ports, choose_port_sides, route_connections and straighten_lines again. If after that a single line still runs outside the drawing or over text, lay it yourself with set_connection_path (points between the locations, on the grid) and check again.
8. render_schematic and LOOK at the picture before you report — a clean check_layout is not enough. Ask yourself: does every location read as one frame with its areas? Any line outside the drawing, across a name, along a frame or through another location? Large empty stretches, or a row pushed apart by one tall location? Does the signal read left to right? Fix what you see; then show the picture and say honestly what is still not nice.
9. Switch port numbers follow the drawing (renumber_ports). Lines the user laid by hand keep their port; if the user wants fixed port numbers for a switch, leave that switch alone.
10. Save only when the user asks. In anything you say to the user, use the AV terms Device, Connection and Port.`;

const RACK_ELEVATION = `You are creating or populating an equipment rack elevation in EasySchematic through the live MCP bridge. Rack elevations are a separate view from the schematic canvas. Work in this order:

1. Call list_racks FIRST to see existing rack-elevation pages, racks and placements, and to get the pageId / rackId / placementId values the other rack tools need.
2. Create a rack with create_rack. Omit pageId to start a new rack-elevation page; pass an existing pageId to add the rack to one. Height (U) and depth (mm) are clamped to the editor's ranges.
3. A Device must already exist on the schematic before it can be mounted — add it there first if needed. Mount existing Devices with place_device_in_rack_batch rather than one at a time.
4. uPosition is 1-based from the bottom of the rack. Batch placements apply in array order and consume the U span / half-rack side they land on, so order them so they do not overlap, and put heavy or deep gear low.
5. A Device's height in U is inferred from its dimensions; half-rack gear is auto-placed on a free side, and gear too small to rack-mount is put on an auto-created 1U shelf (the response carries that shelfId).`;

const MODULAR_CHASSIS = `You are configuring a modular Device — a chassis with card slots — in EasySchematic through the live MCP bridge. Work in this order:

1. Call get_device on the chassis to read its slots (each slot has an id and a slot family).
2. For an empty slot, call list_slot_cards(deviceId, slotId) to get compatible card templateIds. If the full community library has not loaded this session, call search_templates once first so live-library cards are included.
3. A card's slot family must match the slot's, or the install is refused. A filled slot is never silently overwritten — call remove_card first if you mean to replace one.
4. Install with install_card_batch rather than one card at a time. Items apply in array order, so an earlier install that opens sub-slots can make a later install into one of them valid.
5. Installing a card adds Ports to the chassis. Re-read get_device after installs to pick up the new Port ids before you connect them.`;

const FLOORPLAN = `You are annotating an architect's floor plan in EasySchematic through the live MCP bridge — producing the installation drawing a fitter works from. Work in this order:

1. Call list_floorplans FIRST. If there is no floorplan page, create one with create_floorplan — kind "loudspeaker" for a Beschallungsplan's headings. A plan has no fixed type: speakers, access points and cameras can share one plan, and each group numbers on its own (speakers per amplifier line 4.1, 4.2 …, access points AP1, AP2 …, set from the template or with numbering/labelPrefix). If a page has no calibrated underlay, tell the user to import the architect's PDF and calibrate it in the editor (Import Plan… → Calibrate) — you cannot do that over the bridge, and symbols placed on an uncalibrated plan will not measure true.
2. Positions are real-world METRES from the top-left corner of the sheet's drawing area (x right, y down). list_floorplans reports how many metres the sheet covers at its scale; stay inside that. Read positions off the user's description or the architect's dimensions, never guess canvas pixels.
3. One symbol group per device family: add_floorplan_group with the legend headline, a description line with model, finish and cable spec, a distinct color/shape, and a labelPrefix that seeds the numbering (e.g. "1.1" for zone 1, "SB." for subwoofers). Groups are the legend rows — get them right before placing.
3a. Plan symbols: where a standard drawing exists, the group should carry it — a fitter, an insurer or a Sachverständiger reads the plan against it. Security devices (cameras, detectors, sirens, panels, access control) take the BHE symbol; sockets, data sockets, light switches, push-buttons, luminaires, emergency lights, meters and door openers take EN 60617-11. Find the id with search_plan_symbols (German names: "Schutzkontaktsteckdose", "Serienschalter", "Fernmeldesteckdose", "Leuchte") and pass it as symbolLibraryId. A group made from a templateId already brings its model's symbol — check list_floorplans (symbolName) before overriding it. If BHE is not loaded in the tab, say so and keep the drawn shape for security devices; never put an EN 60617-11 drawing on a security device instead. Loudspeakers, microphones and displays keep their shapes. EN 60617-11 symbols come in one orientation: turn the group (rotationDeg) or single symbols so each sits right against its wall, and ask the user once how the first one should face if the plan does not show it. Electrical installation goes into one group "Elektro" without templateId (security devices into "Sicherheitstechnik"): give each symbol its own symbolLibraryId in place_floorplan_symbols — socket, switch, luminaire side by side, each its own legend row — instead of a group per symbol. Norm symbols are always black; the only fill is symbolFill "#ffffff" (white background).
4. Place symbols with place_floorplan_symbols (the batch tool). Every symbol stands for a device on the schematic — never place a bare symbol: link deviceId from get_schematic where the device exists, otherwise pass templateId (or give the group a templateId) and the device is added to the schematic with the symbol. On a loudspeaker plan give each symbol its lineNo (amplifier line / circuit) and let n run per line; use labelPosition to keep labels clear of walls and other symbols.
4b. On a loudspeaker plan, bind the lines to the amplifiers: call sync_floorplan_lines once the schematic is wired (amplifier speaker-level outputs → speakers, loop-through included) — each channel with speakers becomes a line and the placed symbols are numbered per channel. Then list_floorplan_lines and read the load verdict per line; set the operating mode / tap with update_floorplan_line where a channel runs 70 V or 100 V, and tell the user about any line that is "nearing" or "exceeds" (which limit, by how many dB) or lacks load data on its templates. The legend prints the line table (line → amplifier channel, quantity, load) automatically.
5. Fill the legend with set_floorplan_legend: headline, notes heading and installation notes (one per line: mounting method, ceiling cut-out, cable type, reinforcement). Write them in the user's language.
6. Fill the drawing block with set_floorplan_drawing_block: title (floor), subtitle (what the drawing shows), fields (project, client with address, scale via {{scale}}, sheet via {{sheetSize}}, date, drawn by, checked by), revisionHeaders in the user's language, and the first revision via revisions or add_floorplan_revision. Use tokens for values that already live in the project title block.
7. Add site remarks next to the symbols they concern with add_floorplan_notes (boxed, short, imperative). Beams and trusses the gear hangs on are drawn with add_floorplan_structures (kind, run of points, trussType, underside heightM) — they are drawings, not devices.
7c. Cables: draw them with add_floorplan_cables where they run — never invent a route; ask the user where the cable goes when the plan does not show it. Each cable points at what it is: abgang (an outgoing cable of a Verteiler page) or connectionId (a connection of the schematic); number, type and colour come from there. Give fromSymbolId / toSymbolId so the ends hang on symbols, laying (ceiling, wall, floor, duct, tray), and for an end that leaves the plan fromText / toText with the metres it still runs. Ducts and trays are drawn once (kind duct / tray) and cables laid on them run along. Lengths need the plan's room height and the symbols' mounting heights — list_floorplans reports heightMissing per cable; tell the user which heights are missing instead of guessing them. Room height and storey of a plan are set with set_floorplan_storey. Rooms: on a plan imported as a vector PDF or a DXF call detect_floorplan_rooms once (when it answers wallLayer: null there are labels but no outlines — call it again with wallLayer set to the layer that holds the walls, from the layers it lists). floorplan_rooms_to_schematic then groups the schematic by those rooms: one box per room with its devices in it — it reads number, name, area and room height off the architect's labels and takes the walls along; report what it marks to check. A room's own height then counts for cables ending in it. A cable that changes storey runs to a riser point: set it once with set_floorplan_riser (it appears on the neighbouring storeys by itself; move it into place there when list_floorplans reports placed: false), then draw the cable to it on one plan (toRiserId) and on from it on the next (fromRiserId) with the same abgang or connectionId — the climb is counted, so do not add it as fromExtraM / toExtraM. Sockets, switches and luminaires are always drawn with their EN 60617-11 symbol, never as a bare shape: a group named for them takes it automatically, otherwise set symbolLibraryId from search_plan_symbols.
7a. Cameras and detectors: give each its coverage area with set_floorplan_coverage({ symbolId, apertureDeg, optics, rotationDeg }). Directions are clockwise degrees with 0 = right of the sheet (90 down, 180 left, 270 up); rotationDeg on an anchored area turns the camera symbol with it, so set the direction there and nowhere else (offsetDeg only for an off-axis lens). Turn other symbols with update_floorplan_symbol({ rotationDeg }); list_floorplans reports each symbol's rotationDeg. For a camera take the horizontal field of view and the megapixels from the manufacturer's datasheet; the reach is then computed. Pass rangeM instead when the area should end at a wall.
7a2. Displays: give each display symbol its size with set_floorplan_display({ symbolId, diagonalIn, lowerEdgeM }) so it is drawn to scale, and pass audience { nearM, depthM, widthM } where people sit. Read the result's viewing block and tell the user plainly when the last row is too far (requiredHeightM is the picture height that would reach it) or the first row too near.
7b. If the user wants the architect's own legend, revision table or title block gone from the print, cover them with set_floorplan_masks (paper mm) and place ours over the same spots — ask for the rough position on the sheet if you cannot infer it.
8. Finish by calling list_floorplans once more and summarising what is on the sheet; remind the user to export the PDF from the floorplan toolbar.`;

const DEVICE_TEMPLATE = `You are creating or changing an own Device template (an "Eigenes Gerät") in EasySchematic through the live MCP bridge. Signed in, own templates live centrally in Odoo: every colleague's library shows them, and drawings that already use one are affected when you change it. Work in this order:

1. Search first: search_templates by maker and model, and by what the device does. If a template fits, use it — do not create a second one. create_device_template refuses a maker and model that already exist and names that template; pass allowDuplicate only when the user wants a second one.
2. Read a candidate with get_device_template: its ports with their ids, its load and detector data, where it is stored (odoo, browser or library), its version and its linked Odoo product.
3. Agree before you write. Take the ports and values from the manufacturer's datasheet or from the user — never guess a port, an impedance, a power rating or a reach. Before you create or write anything, name in one sentence the port list (count, signal, direction) and the values you will set, with where they come from. If the datasheet is not at hand, ask.
4. Create with create_device_template. Derive from a similar template whenever one exists: baseTemplateId copies everything (slots, load data, plan symbol, ports) and you pass only what differs — ports, when given, replace the base's ports completely — this is also how you adapt a built-in or community template, which cannot be edited. Without a base, deviceType and ports are required; an unknown deviceType is refused with the closest matches. Give speakerLoad (loudspeaker), ampLoad (amplifier), detection (detector reach: sector, circle or rect), cameraLens (camera with a fixed lens: field of view and megapixels) or micCoverage (ceiling microphone) when the device has them — the load reports and the floorplan coverage read them. For a DIN-rail device (KNX actuator, power supply, IP router, Shelly Pro) give verteiler — width in TE and the terminals as printed, with side, place and function, channel terminals paired (A in, A' out) — so the Verteilerplan draws it with its real terminals; read it off the terminal diagram, never guess. referenceUrl and imageUrl are https links.
5. Change with update_device_template: call get_device_template first and pass its version as baseVersion. If someone else changed the template meanwhile, the command refuses and says who and when — read again, check the change still makes sense, then retry. Only the fields you pass change; a load, detector or microphone block is replaced whole and null removes it. ports is the new complete list: an entry with an existing port's id changes only what it names, an entry without id is a new port, and existing ports you leave out are removed — so pass every port you want to keep.
6. Drawings never change by themselves. Placed devices keep their old copy; the editor shows drift ("template changed") and the user updates them there. Tell the user which change you made and that drawings using this template will show drift. When the result lists removedPorts and connectedInOpenDrawing is true, say which connections in the open drawing hang on those ports.
7. Odoo product: link one with productId (find it with the Odoo connector's search_records on product.product) only when maker and model match the product or the user says so. Changing only the product needs no baseVersion.
8. You cannot archive or delete a template — the user does that in the editor's device library or in Odoo. Not signed in, the template is saved in this browser only; say so.
9. To use the new template, add it with add_devices and its templateId as with any other Device. A placed Device gets its own port ids, not the template's: read them with get_device before you connect it.`;

const VERTEILER = `You are documenting an electrical distribution board (Verteiler: Hauptverteilung, Unterverteilung, KNX-Verteiler) in EasySchematic through the live MCP bridge. One Verteiler page draws the Verteilerplan (terminal strips, all-pole or single-line), the Aufbauplan (enclosure and DIN rails) and the lists (circuits, terminals, cables, actuators) from one data set: elements in a tree from the Einspeisung, each with its outgoing cables (Abgänge). Talk to the user in the electrician's terms: LS, FI, FI/LS, Vorsicherung, Hauptschalter, ÜSS, Zähler, Abgang, Klemmleiste, Kennzeichen. Work in this order:

1. list_verteiler: see what exists and build on an existing page; create_verteiler only for a new board. Before clear_verteiler on a board with content, tell the user: it removes all elements, KNX lines and notes (one undo brings them back).
2. Head with create_verteiler or update_verteiler: einspeisung (netzform, leiter — L1NPE for a single-phase board, vorsicherung, zuleitung), the title block, paper A4 or A3.
3. Elements with add_verteiler_elements, top down, nested with children: Hauptschalter, SLS or Vorsicherung, then ÜSS and Zähler, then each FI with its LS, then LS outside an FI, then devices in series behind their LS (contactor, actuator, impulse relay, timer, power supply). One call can hold a whole FI group; pass parent with a Kennzeichen ("-Q2") to continue behind an element that exists.
4. LS, FI, FI/LS, fuses, SLS, Hauptschalter, ÜSS and Zähler are built-in kinds (art) with pole and kennwerte (charakteristik, nennstromA, differenzstromMa, fiTyp). They never need a library template — do not search for one. Only DIN-rail devices with their own terminals (KNX actuators, power supplies, Shelly Pro, timers) take a templateId; find it with search_templates (it must have a terminal layout). If there is none, add the element without it (hersteller, artikel as text) and offer to create the template with the "device-template" playbook.
5. Cables: give each Abgang its ziel (room or consumer), and klemmleiste, klemmen and leitung when known; without klemmen it takes the next free terminals, as in the editor. An actuator's channels carry their own cables (kanaele).
6. Never guess ratings, widths or cross-sections. From a photo, take what is printed; a value that is only plausible gets stufe "P", an open one stufe "?" and stays empty. Ask the user rather than invent a value.
7. Kennzeichen (-Q1, -F1.1 …) are derived in panel order; set kennzeichen only where the board is labelled otherwise. Address elements by elementId or Kennzeichen from list_verteiler; change them with update_verteiler_element (an Abgang named by abgangId keeps its id and its floor-plan links) and remove them with remove_verteiler_element.
8. KNX lines (update_verteiler, knxLinien) document a line: address, power supply, IP router. The bus power supply itself is an element (art netzteil) behind its LS; it needs no Abgang when it stays inside the board.
9. Aufbau: update_verteiler with aufbau sets the enclosure and the rails (TE per rail, device or terminal rail, reserve in percent). Devices fill the rails in plan order; moving single devices stays manual in the editor.
10. Finish with list_verteiler: summarise the tree and name every finding, art fehler first, then hinweis. Remind the user to check the plan in the editor and export the PDF there.`;

const PLAYBOOKS: Record<string, { body: string; argName: string; noArgFallback: string }> = {
  "build-schematic": {
    body: BUILD_SCHEMATIC,
    argName: "brief",
    noArgFallback: "No brief was supplied — summarise the current schematic with get_schematic and ask the user what they want to build or change.",
  },
  "rack-elevation": {
    body: RACK_ELEVATION,
    argName: "rack",
    noArgFallback: "No rack was described — call list_racks and ask the user which rack to build or what to mount.",
  },
  "modular-chassis": {
    body: MODULAR_CHASSIS,
    argName: "chassis",
    noArgFallback: "No chassis was named — list the modular Devices with get_schematic / get_device and ask the user which one to configure.",
  },
  "device-template": {
    body: DEVICE_TEMPLATE,
    argName: "device",
    noArgFallback: "No device was named — ask the user which device to describe or which own template to change, and for its datasheet.",
  },
  verteiler: {
    body: VERTEILER,
    argName: "board",
    noArgFallback: "No board was described — call list_verteiler and ask the user which board to document and what is in it (a list, photos or the labelling).",
  },
  floorplan: {
    body: FLOORPLAN,
    argName: "plan",
    noArgFallback: "No plan was described — call list_floorplans and ask the user which floor to draw and which devices go where.",
  },
};

/**
 * Resolve a named playbook into prompt messages. The user's free-text argument, if
 * given, is appended as a second line so the assistant has the concrete task in hand.
 * Throws an MCP InvalidParams error for an unknown prompt name.
 */
export function getPrompt(name: string, args?: Record<string, string>): GetPromptResult {
  const playbook = PLAYBOOKS[name];
  if (!playbook) {
    throw new McpError(ErrorCode.InvalidParams, `Unknown prompt: ${name}`);
  }
  const detail = args?.[playbook.argName]?.trim();
  const tail = detail ? `The user's request: ${detail}` : playbook.noArgFallback;
  return {
    description: PROMPTS.find((p) => p.name === name)?.description,
    messages: [
      {
        role: "user",
        content: { type: "text", text: `${playbook.body}\n\n${tail}` },
      },
    ],
  };
}
