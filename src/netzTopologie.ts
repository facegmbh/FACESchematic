/**
 * FACE: which port is cabled to which, end to end, through everything that only passes the
 * cable on (SPEC-netzwerk-vlan.md, E).
 *
 * A camera's run goes camera → wall plate → patch panel → switch. On the schematic that is
 * several connections, some of them stubbed, some carrying `patchHops` (panels the cable
 * passes without being drawn to them). The PoE budget, the subnet check, the DHCP reach and
 * the switch-port automatic all need the one fact at its ends: camera port ↔ switch port.
 *
 * What passes a cable on is a port with direction "passthrough" (patch panel, wall plate,
 * feed-through): its rear and front handles are one port, so the walk leaves it by the other
 * connection on the same port. Stub pairs are joined back into one connection first.
 *
 * Nothing here looks at a connection's signal type to classify the run: an edge takes the
 * signal of the port it was drawn from, so Dante↔switch is sometimes "dante", sometimes
 * "ethernet". What a run is follows from the end device's port.
 */

import type { ConnectionEdge, DeviceData, PatchHop, Port, SchematicNode, SignalType } from "./types";
import { findPortByHandle } from "./portHandles";
import { istSwitch } from "./netzwerk";

export interface NetzEnde {
  nodeId: string;
  portId: string;
}

/** One cable run between two ports that are not pass-through, with what it passes on the way. */
export interface NetzVerbindung {
  a: NetzEnde;
  b: NetzEnde;
  /** Pass-through ports between a and b, in order from a: drawn panels and `patchHops`. */
  ueber: PatchHop[];
  /** The edge ids the run is made of (stub legs included). */
  kanten: string[];
  /** Signal of the first edge — only a fallback where neither end port says more. */
  signal: SignalType;
}

interface Segment {
  a: NetzEnde;
  b: NetzEnde;
  hops: PatchHop[];
  kanten: string[];
  signal: SignalType;
}

const key = (e: NetzEnde) => `${e.nodeId}:${e.portId}`;

function portVon(byId: Map<string, SchematicNode>, nodeId: string, handle: string | null | undefined): Port | undefined {
  const n = byId.get(nodeId);
  if (!n || n.type !== "device" || !handle) return undefined;
  const data = n.data as DeviceData;
  return Array.isArray(data?.ports) ? findPortByHandle(data, handle) : undefined;
}

/** Every connection as one segment between two device ports; stub pairs joined. */
function segmente(nodes: readonly SchematicNode[], edges: readonly ConnectionEdge[], byId: Map<string, SchematicNode>): Segment[] {
  const stubIds = new Set(nodes.filter((n) => n.type === "stub-label").map((n) => n.id));
  const out: Segment[] = [];
  const legs = new Map<string, { src?: { id: string; handle?: string | null }; tgt?: { id: string; handle?: string | null }; hops: PatchHop[]; kanten: string[]; signal: SignalType }>();
  for (const e of edges) {
    if (!e.data) continue;
    const link = e.data.linkedConnectionId;
    const hops = e.data.patchHops ?? [];
    if (!link) {
      const pa = portVon(byId, e.source, e.sourceHandle);
      const pb = portVon(byId, e.target, e.targetHandle);
      if (pa && pb) out.push({ a: { nodeId: e.source, portId: pa.id }, b: { nodeId: e.target, portId: pb.id }, hops, kanten: [e.id], signal: e.data.signalType });
      continue;
    }
    const l = legs.get(link) ?? { hops: [], kanten: [], signal: e.data.signalType };
    if (stubIds.has(e.target)) l.src = { id: e.source, handle: e.sourceHandle };
    if (stubIds.has(e.source)) l.tgt = { id: e.target, handle: e.targetHandle };
    if (hops.length > 0 && l.hops.length === 0) l.hops = hops;
    l.kanten.push(e.id);
    legs.set(link, l);
  }
  for (const l of legs.values()) {
    if (!l.src || !l.tgt) continue;
    const pa = portVon(byId, l.src.id, l.src.handle);
    const pb = portVon(byId, l.tgt.id, l.tgt.handle);
    if (pa && pb) out.push({ a: { nodeId: l.src.id, portId: pa.id }, b: { nodeId: l.tgt.id, portId: pb.id }, hops: l.hops, kanten: l.kanten, signal: l.signal });
  }
  return out;
}

/** Index of the cable runs of a drawing, by port. Build once, ask many times. */
export interface NetzIndex {
  verbindungen: NetzVerbindung[];
  /** Runs at a port: the far end and what lies between, seen from this port. */
  gegenstellen(nodeId: string, portId: string): { ende: NetzEnde; ueber: PatchHop[]; verbindung: NetzVerbindung }[];
  /** The switch port a port ends at (SPEC E: angeschlossenerSwitchPort). */
  switchPort(nodeId: string, portId: string): { switchNodeId: string; switchPortId: string; ueber: PatchHop[] } | undefined;
}

export function netzIndex(nodes: readonly SchematicNode[], edges: readonly ConnectionEdge[]): NetzIndex {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const segs = segmente(nodes, edges, byId);
  const istDurchgang = (e: NetzEnde) => portVon(byId, e.nodeId, e.portId)?.direction === "passthrough";
  const anPort = new Map<string, Segment[]>();
  for (const s of segs) for (const e of [s.a, s.b]) {
    const k = key(e);
    const list = anPort.get(k);
    if (list) list.push(s);
    else anPort.set(k, [s]);
  }

  const verbindungen: NetzVerbindung[] = [];
  const benutzt = new Set<Segment>();
  for (const start of segs) {
    if (benutzt.has(start)) continue;
    // Walk from a real end of this segment; a segment between two pass-through ports is
    // reached from the run it belongs to.
    const von = !istDurchgang(start.a) ? start.a : !istDurchgang(start.b) ? start.b : undefined;
    if (!von) continue;
    const ueber: PatchHop[] = [];
    const kanten: string[] = [];
    let seg = start;
    let hier = von;
    let ende: NetzEnde | undefined;
    const lauf = new Set<Segment>();
    for (;;) {
      lauf.add(seg);
      kanten.push(...seg.kanten);
      const vorwaerts = seg.a === hier || key(seg.a) === key(hier);
      ueber.push(...(vorwaerts ? seg.hops : [...seg.hops].reverse()));
      const dort = vorwaerts ? seg.b : seg.a;
      if (!istDurchgang(dort)) { ende = dort; break; }
      ueber.push({ panelNodeId: dort.nodeId, portId: dort.portId });
      const weiter = (anPort.get(key(dort)) ?? []).find((s) => !lauf.has(s) && !benutzt.has(s));
      if (!weiter) break; // the cable stops at the panel
      seg = weiter;
      hier = dort;
    }
    for (const s of lauf) benutzt.add(s);
    if (ende) verbindungen.push({ a: von, b: ende, ueber, kanten, signal: start.signal });
  }

  const jePort = new Map<string, { ende: NetzEnde; ueber: PatchHop[]; verbindung: NetzVerbindung }[]>();
  for (const v of verbindungen) {
    const add = (hier: NetzEnde, ende: NetzEnde, ueber: PatchHop[]) => {
      const list = jePort.get(key(hier)) ?? [];
      list.push({ ende, ueber, verbindung: v });
      jePort.set(key(hier), list);
    };
    add(v.a, v.b, v.ueber);
    add(v.b, v.a, [...v.ueber].reverse());
  }

  return {
    verbindungen,
    gegenstellen: (nodeId, portId) => jePort.get(`${nodeId}:${portId}`) ?? [],
    switchPort: (nodeId, portId) => {
      for (const g of jePort.get(`${nodeId}:${portId}`) ?? []) {
        const n = byId.get(g.ende.nodeId);
        if (n?.type === "device" && istSwitch(n.data as DeviceData)) {
          return { switchNodeId: g.ende.nodeId, switchPortId: g.ende.portId, ueber: g.ueber };
        }
      }
      return undefined;
    },
  };
}

/** SPEC E: the switch port a device port ends at, through stubs, patch hops and panels. */
export function angeschlossenerSwitchPort(
  nodes: readonly SchematicNode[],
  edges: readonly ConnectionEdge[],
  nodeId: string,
  portId: string,
): { switchNodeId: string; switchPortId: string; ueber: PatchHop[] } | undefined {
  return netzIndex(nodes, edges).switchPort(nodeId, portId);
}
