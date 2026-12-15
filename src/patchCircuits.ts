/**
 * Derived logic for patched connections (edge.data.patchHops).
 *
 * A "patched" connection is one canvas edge A→B whose physical path passes through
 * N patch-panel ports. This module derives the N+1 physical segments and per-panel
 * port occupancy. Pure functions — no store access.
 */
import type {
  SchematicNode,
  ConnectionEdge,
  DeviceData,
  Port,
  PatchHop,
  ConnectorType,
  DeviceTemplate,
} from "./types";
import { resolvePort, resolvePortLabel, getRoomLabel } from "./packList";
import { transformLabelNow } from "./labelCaseUtils";
import { areConnectorsCompatible } from "./connectorTypes";
import { connectorLabel } from "./typeRegistry";
import { t } from "./i18n";
import type { DoseAmPort } from "./patchDosen";
import { KEYSTONE_TRAEGER_ID } from "./keystoneModule";
import { istSwitch } from "./netzwerk";

export interface PatchPointInfo {
  kind: "device" | "panel";
  nodeId: string;
  /** Display label of the device/panel at this point. */
  label: string;
  portLabel: string;
  /** Resolved Port object when available (used for connector-pair cable typing). */
  port?: Port;
  /** Room label ("Unknown" when unparented / off-canvas). */
  room: string;
  /** Panel points only: the face of the port this end of the segment is plugged into. */
  face?: "rear" | "front";
}

export interface PatchSegmentInfo {
  index: number;
  /** "A", "B", … — "" when the connection has no hops. */
  suffix: string;
  /** `${baseCableId}-${suffix}`, or baseCableId when unpatched. */
  autoLabel: string;
  /** Override (patchSegments[index].label) if set, else autoLabel. */
  label: string;
  overridden: boolean;
  from: PatchPointInfo;
  to: PatchPointInfo;
  /** Per-segment length override, "" when unset. */
  cableLength: string;
}

const SUFFIXES = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Build a PatchPointInfo for a real device endpoint of an edge. */
export function devicePoint(
  nodes: SchematicNode[],
  nodeId: string,
  handleId: string | null | undefined,
): PatchPointInfo {
  const node = nodes.find((n) => n.id === nodeId);
  const label = node?.type === "device"
    ? transformLabelNow((node.data as DeviceData).label || "Unnamed")
    : "Unknown";
  return {
    kind: "device",
    nodeId,
    label,
    portLabel: node ? resolvePortLabel(node, handleId) : "",
    port: resolvePort(node, handleId),
    room: node ? getRoomLabel(nodes, node.parentId) : "Unknown",
  };
}

/** Panel-side point. `face` picks the connector reported for cable typing — which face
 *  a segment lands on comes from `panelSeiteZurQuelle`. */
function panelPoint(
  nodes: SchematicNode[],
  hop: PatchHop,
  face: "rear" | "front",
): PatchPointInfo | null {
  const node = nodes.find((n) => n.id === hop.panelNodeId);
  if (!node || node.type !== "device") return null;
  const data = node.data as DeviceData;
  const port = data.ports.find((p) => p.id === hop.portId);
  if (!port) return null;
  const faced: Port = {
    ...port,
    connectorType: (face === "rear" ? port.rearConnectorType : port.frontConnectorType) ?? port.connectorType,
    gender: (face === "rear" ? port.rearGender : port.frontGender) ?? port.gender,
  };
  return {
    kind: "panel",
    nodeId: node.id,
    label: transformLabelNow(data.label || "Unnamed Panel"),
    portLabel: transformLabelNow(port.label || port.id),
    port: faced,
    room: getRoomLabel(nodes, node.parentId),
    face,
  };
}

/**
 * The face of every panel on a connection that looks toward the connection's source.
 * The switch is always patched on the front, the outlet or device always on the rear
 * (Jean-Luc, 14.12.): a switch at the source turns the source side to the front. With no
 * switch, or one at both ends, the line's direction decides — arriving rear, leaving front.
 */
export function panelSeiteZurQuelle(
  nodes: SchematicNode[],
  srcNodeId: string,
  tgtNodeId: string,
): "rear" | "front" {
  return switchEnde(nodes, srcNodeId, tgtNodeId) === "quelle" ? "front" : "rear";
}

/** Which end of a connection is the switch: only one of the two counts. */
function switchEnde(nodes: SchematicNode[], srcNodeId: string, tgtNodeId: string): "quelle" | "ziel" | null {
  const sw = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    return n?.type === "device" && istSwitch(n.data as DeviceData);
  };
  const q = sw(srcNodeId), z = sw(tgtNodeId);
  return q && !z ? "quelle" : z && !q ? "ziel" : null;
}

/**
 * The segments of a connection are counted from the switch: cable A is always the patch
 * cord at the switch (SPEC-elektro-schema-verbindung.md 1c). True when the line is drawn
 * toward the switch, so the lists show its segments the other way round. Segment indices —
 * and the hand-set labels stored against them — stay in the line's direction, so a label
 * stays on its physical cable.
 */
export function vomZielGezaehlt(nodes: SchematicNode[], srcNodeId: string, tgtNodeId: string): boolean {
  return switchEnde(nodes, srcNodeId, tgtNodeId) === "ziel";
}

const andere = (f: "rear" | "front"): "rear" | "front" => (f === "rear" ? "front" : "rear");

/** The two faces of a hopped port: the segment and far end plugged into its rear and front. */
export function hopSeiten(
  segs: PatchSegmentInfo[],
  hopIndex: number,
): { rear: { seg: PatchSegmentInfo; far: PatchPointInfo }; front: { seg: PatchSegmentInfo; far: PatchPointInfo } } | null {
  const zurQuelle = segs[hopIndex];
  const zumZiel = segs[hopIndex + 1];
  if (!zurQuelle || !zumZiel) return null;
  const q = { seg: zurQuelle, far: zurQuelle.from };
  const z = { seg: zumZiel, far: zumZiel.to };
  return zurQuelle.to.face === "front" ? { rear: z, front: q } : { rear: q, front: z };
}

/** Hops whose panel node + port still resolve. Stale hops (panel deleted while the file
 *  was edited elsewhere) are dropped defensively rather than crashing schedules. */
export function resolvableHops(edge: ConnectionEdge, nodes: SchematicNode[]): PatchHop[] {
  const hops = edge.data?.patchHops ?? [];
  if (hops.length === 0) return hops;
  return hops.filter((h) => panelPoint(nodes, h, "rear") !== null);
}

/**
 * Derive the physical segments of a connection.
 * `srcPoint`/`tgtPoint` are the OUTER endpoints, prebuilt by the caller — this keeps
 * stub-split reconciliation (linkedConnectionId partner-following) in one place
 * (cableSchedule) instead of duplicating it here.
 */
export function getPatchSegments(
  edge: ConnectionEdge,
  nodes: SchematicNode[],
  baseCableId: string,
  srcPoint: PatchPointInfo,
  tgtPoint: PatchPointInfo,
): PatchSegmentInfo[] {
  const rawHops = edge.data?.patchHops ?? [];
  const hops = resolvableHops(edge, nodes);
  // Overrides are stored against the ORIGINAL segment indices. If read-time filtering
  // dropped a stale hop, positional indexing would bind every later override to the
  // wrong physical run — safer to ignore them all (matches stripDeadHops policy).
  const overrides = hops.length === rawHops.length ? (edge.data?.patchSegments ?? []) : [];

  if (hops.length === 0) {
    return [{
      index: 0, suffix: "", autoLabel: baseCableId, label: baseCableId,
      overridden: false, from: srcPoint, to: tgtPoint, cableLength: "",
    }];
  }

  const segs: PatchSegmentInfo[] = [];
  const segCount = hops.length + 1;
  const zurQuelle = panelSeiteZurQuelle(nodes, srcPoint.nodeId, tgtPoint.nodeId);
  const umgekehrt = vomZielGezaehlt(nodes, srcPoint.nodeId, tgtPoint.nodeId);
  for (let i = 0; i < segCount; i++) {
    const from = i === 0 ? srcPoint : panelPoint(nodes, hops[i - 1], andere(zurQuelle))!;
    const to = i === segCount - 1 ? tgtPoint : panelPoint(nodes, hops[i], zurQuelle)!;
    const n = umgekehrt ? segCount - 1 - i : i;
    const suffix = SUFFIXES[n] ?? `Z${n}`;
    const autoLabel = `${baseCableId}-${suffix}`;
    const ov = overrides[i];
    segs.push({
      index: i,
      suffix,
      autoLabel,
      label: ov?.label?.trim() || autoLabel,
      overridden: !!ov?.label?.trim(),
      from,
      to,
      cableLength: ov?.cableLength ?? "",
    });
  }
  return segs;
}

export interface HopConnectorMismatch {
  /** Which face of the new panel port doesn't mate. */
  face: "rear" | "front";
  panelConnector: ConnectorType;
  otherConnector: ConnectorType;
  /** "Device Label Port" on the other end of the offending segment. */
  otherLabel: string;
}

/**
 * Whether a hop can physically land on a panel port, checked at the CONNECTOR level only.
 * A patch panel is signal-agnostic conduit — AES3 through an analog XLR panel is a real
 * thing people do — but BNC does not fit an RJ45 jack no matter the signal.
 *
 * Hops append to the end of the path, so the new panel's face toward the source takes
 * over arrival from the previous point and the other face feeds the run to the target.
 * Returns null when compatible, or when either side's connector is unknown
 * (`areConnectorsCompatible` treats missing info as "no mismatch").
 */
export function checkHopConnectors(
  edge: ConnectionEdge,
  nodes: SchematicNode[],
  hop: PatchHop,
  srcPoint: PatchPointInfo,
  tgtPoint: PatchPointInfo,
): HopConnectorMismatch | null {
  const zurQuelle = panelSeiteZurQuelle(nodes, srcPoint.nodeId, tgtPoint.nodeId);
  const newIn = panelPoint(nodes, hop, zurQuelle);
  const newOut = panelPoint(nodes, hop, andere(zurQuelle));
  if (!newIn || !newOut) return null;

  const hops = resolvableHops(edge, nodes);
  const prev = hops.length === 0
    ? srcPoint
    : panelPoint(nodes, hops[hops.length - 1], andere(zurQuelle)) ?? srcPoint;

  const checks = [
    { face: zurQuelle, panel: newIn, other: prev },
    { face: andere(zurQuelle), panel: newOut, other: tgtPoint },
  ];
  for (const c of checks) {
    const panelConnector = c.panel.port?.connectorType;
    const otherConnector = c.other.port?.connectorType;
    if (panelConnector && otherConnector && !areConnectorsCompatible(panelConnector, otherConnector)) {
      return {
        face: c.face,
        panelConnector,
        otherConnector,
        otherLabel: `${c.other.label} ${c.other.portLabel}`.trim(),
      };
    }
  }
  return null;
}

export type PortOccupant =
  | { kind: "hop"; edgeId: string; hopIndex: number }
  | { kind: "wired"; rearEdgeId?: string; frontEdgeId?: string };

/**
 * Port occupancy per panel: merges metadata hops AND physically wired edges
 * (panel on canvas with edges on `${portId}-rear` / `${portId}-front` handles).
 * A port is available for a new hop only when it has NO occupant of either kind.
 */
export function getPanelOccupancy(
  nodes: SchematicNode[],
  edges: ConnectionEdge[],
): Map<string, Map<string, PortOccupant>> {
  const occ = new Map<string, Map<string, PortOccupant>>();
  const panelIds = new Set(
    nodes
      .filter((n) => n.type === "device" && (n.data as DeviceData).deviceType === "patch-panel")
      .map((n) => n.id),
  );
  const put = (panelId: string, portId: string, o: PortOccupant) => {
    let m = occ.get(panelId);
    if (!m) { m = new Map(); occ.set(panelId, m); }
    m.set(portId, o);
  };

  // Wired edges first (hop assignment is blocked on wired ports, so hops never collide).
  for (const e of edges) {
    for (const side of ["source", "target"] as const) {
      const nodeId = side === "source" ? e.source : e.target;
      const handle = side === "source" ? e.sourceHandle : e.targetHandle;
      if (!panelIds.has(nodeId) || !handle) continue;
      const m = /^(.*)-(rear|front)$/.exec(handle);
      if (!m) continue;
      const [, portId, face] = m;
      const existing = occ.get(nodeId)?.get(portId);
      const wired: PortOccupant = existing?.kind === "wired" ? { ...existing } : { kind: "wired" };
      if (face === "rear") wired.rearEdgeId = e.id; else wired.frontEdgeId = e.id;
      put(nodeId, portId, wired);
    }
  }
  for (const e of edges) {
    // Iterate the FILTERED hop list so hopIndex lines up with getPatchSegments output
    // (which is also built from resolvableHops) even when a stale hop was dropped.
    resolvableHops(e, nodes).forEach((h, i) => {
      if (!panelIds.has(h.panelNodeId)) return;
      if (occ.get(h.panelNodeId)?.get(h.portId)) return; // wired wins (shouldn't co-occur)
      put(h.panelNodeId, h.portId, { kind: "hop", edgeId: e.id, hopIndex: i });
    });
  }
  return occ;
}

/** Templates the Patch Bay's "+ Add panel" picker offers: anything typed as a patch
 *  panel — the user's own (saved from the device editor, #424) first, then the library —
 *  deduped by id (label when there's no id). */
export function patchPanelPickerTemplates(
  customTemplates: DeviceTemplate[],
  libraryTemplates: DeviceTemplate[],
): DeviceTemplate[] {
  const seen = new Set<string>();
  // FACE's own keystone carrier leads the library (src/devices/infrastructure.ts).
  const library = [...libraryTemplates].sort((a, b) => Number(b.id === KEYSTONE_TRAEGER_ID) - Number(a.id === KEYSTONE_TRAEGER_ID));
  return [...customTemplates, ...library].filter((t) => {
    if (t.deviceType !== "patch-panel") return false;
    // Without a single circuit the Patch Bay has nothing to draw — the community library
    // has panels modelled as loose ports.
    if (!t.ports.some((p) => p.direction === "passthrough")) return false;
    const key = t.id ?? t.label;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function isPortAvailable(
  occ: Map<string, Map<string, PortOccupant>>,
  panelNodeId: string,
  portId: string,
): boolean {
  return !occ.get(panelNodeId)?.get(portId);
}

/** Segments for an edge using its own endpoints, following a stub-split partner leg
 *  to the real target when linkedConnectionId is set. Convenience for UI/PDF callers;
 *  cableSchedule builds endpoints from its already-reconciled rows instead. */
export function segmentsForEdge(
  edge: ConnectionEdge,
  nodes: SchematicNode[],
  edges: ConnectionEdge[],
  baseCableId: string,
): PatchSegmentInfo[] {
  const partner = edge.data?.linkedConnectionId
    ? edges.find((p) => p.id !== edge.id && p.data?.linkedConnectionId === edge.data?.linkedConnectionId)
    : undefined;
  const tgtEdge = partner ?? edge;
  return getPatchSegments(
    edge, nodes, baseCableId,
    devicePoint(nodes, edge.source, edge.sourceHandle),
    devicePoint(nodes, tgtEdge.target, tgtEdge.targetHandle),
  );
}

export interface PortFaceDisplay {
  /** Segment (or wired-cable) label shown on the chip / strip. */
  cableLabel: string;
  /** Far-end device/panel name. */
  farLabel: string;
  farPortLabel: string;
  /** Segment index for hop faces (enables label override editing); undefined for wired faces. */
  segIndex?: number;
  overridden?: boolean;
}

export interface PortDisplay {
  kind: "hop" | "wired" | "dose";
  /** The hop edge, or the first wired edge, occupying this port; "" for an outlet alone. */
  edgeId: string;
  signalType?: string;
  /** Field side: the outlet or device. */
  rear?: PortFaceDisplay;
  /** Patch side: the switch. */
  front?: PortFaceDisplay;
  /** The data outlet of the floor plan on this port's rear. */
  dose?: DoseAmPort;
}

/** A port takes a connection on its front while nothing but an outlet lies on it. */
export function nimmtVerbindung(display: PortDisplay | null | undefined): boolean {
  return !display || display.kind === "dose";
}

/** The rear face of a port an outlet of the floor plan lies on: its number, the outlet, where. */
export function doseFace(dose: DoseAmPort): PortFaceDisplay {
  return { cableLabel: dose.nummer, farLabel: dose.dose, farPortLabel: dose.raum ?? dose.plan };
}

/** Resolve what to show for one panel port — hop-routed segments, physically wired
 *  remotes, or the data outlet of the floor plan on its rear (src/patchDosen.ts). Shared
 *  by the Patch Panels page renderer and the strips PDF so screen and paper never
 *  disagree. Returns null for spare ports. */
export function resolvePortDisplay(
  panelNodeId: string,
  portId: string,
  occ: Map<string, Map<string, PortOccupant>>,
  nodes: SchematicNode[],
  edges: ConnectionEdge[],
  cableIdFor: (edge: ConnectionEdge) => string,
  dose?: DoseAmPort,
): PortDisplay | null {
  const occupant = occ.get(panelNodeId)?.get(portId);
  if (!occupant) return dose ? { kind: "dose", edgeId: "", rear: doseFace(dose), dose } : null;

  if (occupant.kind === "hop") {
    const edge = edges.find((e) => e.id === occupant.edgeId);
    if (!edge) return null;
    const seiten = hopSeiten(segmentsForEdge(edge, nodes, edges, cableIdFor(edge)), occupant.hopIndex);
    if (!seiten) return null;
    const face = ({ seg, far }: { seg: PatchSegmentInfo; far: PatchPointInfo }): PortFaceDisplay => ({
      cableLabel: seg.label, farLabel: far.label, farPortLabel: far.portLabel,
      segIndex: seg.index, overridden: seg.overridden,
    });
    // The outlet lies on the rear: its run is the rear cable, the device sits beyond it.
    const rear = dose
      ? { ...face(seiten.rear), farPortLabel: [seiten.rear.far.portLabel, t("via outlet {dose}", { dose: dose.nummer })].filter(Boolean).join(" · ") }
      : face(seiten.rear);
    return {
      kind: "hop",
      edgeId: edge.id,
      signalType: edge.data?.signalType as string | undefined,
      rear,
      front: face(seiten.front),
      ...(dose ? { dose } : {}),
    };
  }

  const wiredFace = (edgeId: string | undefined): PortFaceDisplay | undefined => {
    if (!edgeId) return undefined;
    const edge = edges.find((e) => e.id === edgeId);
    if (!edge) return undefined;
    const isSource = edge.source === panelNodeId;
    const p = devicePoint(nodes, isSource ? edge.target : edge.source, isSource ? edge.targetHandle : edge.sourceHandle);
    return { cableLabel: cableIdFor(edge), farLabel: p.label, farPortLabel: p.portLabel };
  };
  const rear = wiredFace(occupant.rearEdgeId) ?? (dose ? doseFace(dose) : undefined);
  const front = wiredFace(occupant.frontEdgeId);
  const firstEdgeId = occupant.rearEdgeId ?? occupant.frontEdgeId ?? "";
  const firstEdge = edges.find((e) => e.id === firstEdgeId);
  return {
    kind: "wired",
    edgeId: firstEdgeId,
    signalType: firstEdge?.data?.signalType as string | undefined,
    rear,
    front,
    ...(dose ? { dose } : {}),
  };
}

/** Characters of a port label that fit over one jack on the Patch Bay face (84px pitch,
 *  10.5px monospace). Longer labels are cut with an ellipsis; the tooltip has the rest. */
export const PATCH_BAY_PORT_LABEL_CHARS = 12;

export interface PatchBayPortText {
  /** Physical position on the panel, "01", "02", … */
  position: string;
  /** The port's own label (DMX1, XLR3, LAN2), display-cased; "" when the port has none. */
  label: string;
  /** `label` cut to fit over the jack. */
  shortLabel: string;
  /** Connector printed inside the jack — the front (patch) face. */
  connector: string;
  /** Hover text: position, full label, and both faces' connectors. */
  tooltip: string;
}

/** What the Patch Bay face prints for one jack. Identical XLR / DMX ports are told apart
 *  by their label, with the connector kept as secondary text inside the jack (#433). */
export function patchBayPortText(
  port: Port,
  index: number,
  display: (s: string) => string = (s) => s,
): PatchBayPortText {
  const position = String(index + 1).padStart(2, "0");
  const label = port.label ? display(port.label) : "";
  const shortLabel = label.length > PATCH_BAY_PORT_LABEL_CHARS
    ? label.slice(0, PATCH_BAY_PORT_LABEL_CHARS - 1) + "…"
    : label;
  const rear = port.rearConnectorType ?? port.connectorType;
  const front = port.frontConnectorType ?? port.connectorType;
  const faces = rear || front
    ? t("Rear: {rear} · Front: {front}", { rear: rear ? connectorLabel(rear) : "—", front: front ? connectorLabel(front) : "—" })
    : "";
  return {
    position,
    label,
    shortLabel,
    connector: front ? connectorLabel(front) : "",
    tooltip: [label ? `${position} · ${label}` : position, faces].filter(Boolean).join("\n"),
  };
}

/** The connections that can run through a patch panel: one per cable (a stub's target leg
 *  is the same cable as its source leg), none that plugs straight in, no power. */
export function patchableConnections(edges: ConnectionEdge[], nodes: SchematicNode[]): ConnectionEdge[] {
  const typeById = new Map(nodes.map((n) => [n.id, n.type]));
  return edges.filter((e) => {
    const sig = e.data?.signalType;
    if (!sig || e.data?.directAttach || sig.startsWith("power")) return false;
    if (e.data?.linkedConnectionId && typeById.get(e.source) === "stub-label") return false;
    return true;
  });
}
