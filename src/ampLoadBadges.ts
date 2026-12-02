/**
 * The load check where the amplifier is: on its speaker outputs in the schematic
 * (asked for 02.12.2026 — "ich will die Belastung auch im Schema an den Amps sehen").
 *
 * The figures are the ones the plan's line table shows (speakerLoad.ts). A channel's
 * operating mode, tap and bridging are still kept with the plan's lines; a channel no plan
 * binds counts as Lo-Z, or the amplifier's only Hi-Z mode.
 */

import type { ConnectionEdge, DeviceTemplate, FloorplanLine, SchematicNode, SchematicPage } from "./types";
import { amplifiersOnSchematic, bridgePartnerSuffix, computeAmplifierLoads, type LoadSpecLookup } from "./speakerLines";
import {
  LINE_MODE_LABELS, LOAD_LIMITER_LABELS, LOAD_STATUS_LABELS, formatHeadroom, formatOhm, formatWatt,
  type ChannelLoadResult, type LoadStatus,
} from "./speakerLoad";

export interface PortLoadBadge {
  portId: string;
  /** What fits beside the port: the impedance in Lo-Z, the power on a 70/100 V line. */
  text: string;
  status: LoadStatus;
  /** Everything else, for the tooltip. */
  title: string;
}

/** Every plan's lines, for the channels they bind. A simulation has none of its own. */
export function linesOfAllPlans(pages: readonly SchematicPage[]): FloorplanLine[] {
  const out: FloorplanLine[] = [];
  for (const page of pages) {
    if (page.type !== "floorplan" || page.simulationOf) continue;
    for (const line of page.lines ?? []) if (line.ampNodeId) out.push(line);
  }
  return out;
}

function badgeOf(portId: string, channelIndex: number, load: ChannelLoadResult): PortLoadBadge | null {
  if (load.speakerCount === 0) return null;
  const known = load.requestedW > 0;
  const text = !known ? "?" : load.mode === "lo-z" ? formatOhm(load.impedanceOhm) : formatWatt(load.requestedW);
  const lines = [
    `${LINE_MODE_LABELS[load.mode]}${load.bridged ? ` · CH ${channelIndex}${bridgePartnerSuffix(channelIndex)}` : ""} · ${load.speakerCount} LS`,
    known ? `${load.mode === "lo-z" ? `${formatOhm(load.impedanceOhm)} · ` : ""}${formatWatt(load.requestedW)}` : "",
    load.headroomDb !== undefined ? `${formatHeadroom(load.headroomDb)}${load.limitedBy ? ` (${LOAD_LIMITER_LABELS[load.limitedBy]})` : ""}` : "",
    LOAD_STATUS_LABELS[load.status],
  ];
  return { portId, text, status: load.status, title: lines.filter(Boolean).join("\n") };
}

/** The badges of every amplifier on the schematic, by amplifier node. */
export function ampLoadBadges(
  nodes: SchematicNode[],
  edges: ConnectionEdge[],
  pages: readonly SchematicPage[],
  lookup: LoadSpecLookup,
): Map<string, PortLoadBadge[]> {
  const loads = computeAmplifierLoads(amplifiersOnSchematic(nodes, edges), linesOfAllPlans(pages), nodes, lookup);
  const out = new Map<string, PortLoadBadge[]>();
  for (const [nodeId, { amplifier, result }] of loads) {
    const badges = amplifier.channels
      .map((ch, i) => badgeOf(ch.portId, ch.channelIndex, result.channels[i]))
      .filter((b): b is PortLoadBadge => b !== null);
    if (badges.length > 0) out.set(nodeId, badges);
  }
  return out;
}

/** One amplifier's badges as a string a store selector can compare — moving a device makes
 *  new node objects on every mouse move, and nothing about the load changes with it. */
type State = { nodes: SchematicNode[]; edges: ConnectionEdge[]; pages: readonly SchematicPage[]; customTemplates: DeviceTemplate[] };
let cache: { state: Pick<State, "nodes" | "edges" | "pages" | "customTemplates">; badges: Map<string, string> } | null = null;

export function ampLoadBadgeString(state: State, nodeId: string, lookupOf: (s: State) => LoadSpecLookup): string {
  if (!cache || cache.state.nodes !== state.nodes || cache.state.edges !== state.edges || cache.state.pages !== state.pages || cache.state.customTemplates !== state.customTemplates) {
    const badges = new Map<string, string>();
    for (const [id, list] of ampLoadBadges(state.nodes, state.edges, state.pages, lookupOf(state))) badges.set(id, JSON.stringify(list));
    cache = { state: { nodes: state.nodes, edges: state.edges, pages: state.pages, customTemplates: state.customTemplates }, badges };
  }
  return cache.badges.get(nodeId) ?? "";
}

export const LOAD_BADGE_COLOR: Record<LoadStatus, string> = {
  ok: "#059669",
  nearing: "#d97706",
  exceeds: "#dc2626",
  unsupported: "#dc2626",
  "no-data": "#64748b",
  empty: "#64748b",
};
