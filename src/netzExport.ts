/**
 * FACE: the export block Odoo reads (SPEC-netzwerk-vlan.md, I). Derived, never edited: written
 * fresh with every save so face_netzplan need not rebuild the topology. Odoo reads only
 * `netzwerk.vlans`, the settings and `netzwerk.export` (face_netzplan/models/drawing_import.py).
 *
 * `stand` (the save time) is set by the save itself (`mitStand`), not here: exportToJSON also
 * feeds the "changed since saved" fingerprint, which a clock would make differ on every call.
 */

import type { ConnectionEdge, DeviceData, NetzwerkEinstellungen, NetzwerkExport, NetzwerkExportPort, NetzwerkExportSwitch, Port, RoomData, SchematicFile, SchematicNode, SchematicPage } from "./types";
import { geraeteOrte, istEndgeraet, istNetzwerkPort, istSwitch } from "./netzwerk";
import { netzIndex } from "./netzTopologie";
import { getRoomLabel } from "./packList";
import { istSwitchNetzPort, switchKontext, switchTabelle } from "./switchPorts";

function data(n: SchematicNode | undefined): DeviceData | undefined {
  return n?.type === "device" ? (n.data as DeviceData) : undefined;
}

/** The equipment rack a node sits in (nearest ancestor room marked as rack). */
function rackVon(byId: Map<string, SchematicNode>, parentId: string | undefined): string | undefined {
  let id = parentId;
  while (id) {
    const n = byId.get(id);
    if (!n || n.type !== "room") return undefined;
    const r = n.data as RoomData;
    if (r.isEquipmentRack) return r.label || undefined;
    id = n.parentId as string | undefined;
  }
  return undefined;
}

/** A device's PoE draw on one port: the port's own, else the device's on its first connected network port. */
function poeAmPort(d: DeviceData, port: Port, erster: string | undefined): number {
  if (port.poeDrawW) return port.poeDrawW;
  if (d.ports.some((p) => p.poeDrawW)) return 0;
  return d.poeDrawW && port.id === erster ? d.poeDrawW : 0;
}

/** Whether the drawing has anything for the block: a switch or an end device with a network port. */
function hatNetz(nodes: readonly SchematicNode[]): boolean {
  return nodes.some((n) => {
    const d = data(n);
    return !!d && Array.isArray(d.ports) && (istSwitch(d) || (istEndgeraet(d) && d.ports.some(istNetzwerkPort)));
  });
}

export function netzwerkExport(
  nodes: readonly SchematicNode[],
  edges: readonly ConnectionEdge[],
  pages: readonly SchematicPage[],
  netz: NetzwerkEinstellungen,
): NetzwerkExport | undefined {
  if (!hatNetz(nodes)) return undefined;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const idx = netzIndex(nodes, edges);
  const orte = geraeteOrte(nodes, pages);
  const alle = nodes as SchematicNode[];
  const ports: NetzwerkExportPort[] = [];
  const switches: NetzwerkExportSwitch[] = [];

  for (const n of nodes) {
    const d = data(n);
    if (!d || !Array.isArray(d.ports) || istSwitch(d) || !istEndgeraet(d)) continue;
    const netzPorts = d.ports.filter(istNetzwerkPort);
    const erster = (netzPorts.find((p) => idx.switchPort(n.id, p.id)) ?? netzPorts[0])?.id;
    const ort = orte.get(n.id) ?? {};
    for (const p of netzPorts) {
      const sw = idx.switchPort(n.id, p.id);
      const key = p.networkConfig?.vlanKey;
      // A port counts when it is planned: in a VLAN, or cabled into the network.
      if (!key && !sw && idx.gegenstellen(n.id, p.id).length === 0) continue;
      const row: NetzwerkExportPort = {
        nodeId: n.id,
        portId: p.id,
        port: p.label,
        geraet: d.label,
        deviceType: d.deviceType,
        poeW: poeAmPort(d, p, erster),
        netzStatus: d.netzStatus === "reserve" ? "reserve" : "fest",
        ueberPatchfeld: (sw?.ueber ?? []).map((h) => h.panelNodeId),
      };
      if (d.manufacturer) row.hersteller = d.manufacturer;
      const modell = d.model ?? d.modelNumber;
      if (modell) row.modell = modell;
      if (d.templateId) row.templateId = d.templateId;
      if (d.odoo?.assetCode) row.assetCode = d.odoo.assetCode;
      const raum = getRoomLabel(alle, n.parentId as string | undefined);
      if (raum) row.raum = raum;
      if (ort.planRaum) row.planRaum = ort.planRaum;
      if (ort.geschoss !== undefined) row.geschoss = ort.geschoss;
      if (key) row.vlanKey = key;
      if (p.networkConfig?.tagged?.length) row.tagged = p.networkConfig.tagged;
      if (p.signalType === "dante" && p.danteNetz) row.danteNetz = p.danteNetz;
      if (p.poeUnbekannt) row.poeUnbekannt = true;
      if (p.networkConfig?.ip && !p.networkConfig.dhcp) row.ip = p.networkConfig.ip;
      if (sw) {
        row.switchNodeId = sw.switchNodeId;
        row.switchPortId = sw.switchPortId;
      }
      if (p.notes) row.notiz = p.notes;
      ports.push(row);
    }
  }

  const ctx = switchKontext(nodes, edges, netz, idx);
  for (const n of nodes) {
    const d = data(n);
    if (!d || !Array.isArray(d.ports) || !istSwitch(d)) continue;
    const ort = orte.get(n.id) ?? {};
    const uplink = d.ports.find((p) => istSwitchNetzPort(p) && p.switchPort?.uplink);
    const row: NetzwerkExportSwitch = {
      nodeId: n.id,
      name: d.label,
      deviceType: d.deviceType,
      ports: d.switchConfig?.japAmp
        ? []
        : switchTabelle(ctx, n.id).map((z) => {
          const out: NetzwerkExportSwitch["ports"][number] = { portId: z.portId, label: z.label, modus: z.modus };
          if (z.gegenstelle) out.gegenstelle = z.gegenstelle;
          if (z.untagged) out.untagged = z.untagged;
          if (z.tagged !== undefined) out.tagged = z.tagged;
          if (z.poe) out.poe = z.poe;
          if (z.uplink) out.uplink = true;
          if (z.lag) out.lag = z.lag;
          if (z.beschreibung) out.beschreibung = z.beschreibung;
          if (z.manuell) out.manuell = true;
          if (z.linkSpeed) out.speed = z.linkSpeed;
          return out;
        }),
    };
    if (d.manufacturer) row.hersteller = d.manufacturer;
    const modell = d.model ?? d.modelNumber;
    if (modell) row.modell = modell;
    if (d.templateId) row.templateId = d.templateId;
    const raum = getRoomLabel(alle, n.parentId as string | undefined);
    if (raum) row.raum = raum;
    const rack = rackVon(byId, n.parentId as string | undefined);
    if (rack) row.rack = rack;
    if (ort.geschoss !== undefined) row.geschoss = ort.geschoss;
    if (d.poeBudgetW) row.poeBudgetW = d.poeBudgetW;
    if (uplink?.linkSpeed) row.uplinkSpeed = uplink.linkSpeed;
    if (d.switchConfig) row.switchConfig = d.switchConfig;
    switches.push(row);
  }
  return { ports, switches };
}

/** The file as it goes out: with the save time on the export block. */
export function mitStand(file: SchematicFile, jetzt = new Date()): SchematicFile {
  if (!file.netzwerk?.export) return file;
  return { ...file, netzwerk: { ...file.netzwerk, export: { stand: jetzt.toISOString(), ...file.netzwerk.export } } };
}

/** The network block as held in the editor: without the derived export. */
export function ohneExport(netz: NetzwerkEinstellungen | undefined): NetzwerkEinstellungen | undefined {
  if (!netz || !("export" in netz)) return netz;
  const { export: _e, ...rest } = netz;
  return rest;
}
