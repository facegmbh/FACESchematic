/**
 * FACE: how each switch port is set, worked out from the drawing (SPEC-netzwerk-vlan.md, C).
 *
 * - A port with one end device in one VLAN: access, untagged = that VLAN, PoE on when it draws.
 * - A port whose far end carries several VLANs (access point, hypervisor, PC with tagging):
 *   trunk, native = Wi-Fi VLAN (access point) or the device's own VLAN, the rest tagged.
 * - Switch ↔ switch: trunk carrying every VLAN needed on the far side of the link (away from
 *   the core), uplink on the side towards the core — so Dante and JAP stand on every uplink
 *   they run over. Both ends of a link carry the same set.
 * - Nothing plugged in: off, or access in Steuerung as a reserve (netzwerk.freiePorts).
 *
 * VLANs are named by key throughout; numbers are looked up only to show. A port set by hand
 * (`manuell`) is left alone. JAP's own AMP switches are AMP's business: their ports are not
 * derived, and to the rest of the network such a switch is one device in Steuerung.
 */

import type { ConnectionEdge, DeviceData, NetzwerkEinstellungen, Port, SchematicNode, SwitchPortConfig } from "./types";
import { NETWORK_SIGNAL_TYPES } from "./connectorTypes";
import { netzIndex, type NetzEnde, type NetzIndex } from "./netzTopologie";
import { istSwitch, netzwerkAktiv, profilVon } from "./netzwerk";
import { getRoomLabel } from "./packList";

/** A switch's port the automatic configures: a network or fibre port, not pass-through. */
export function istSwitchNetzPort(port: Port): boolean {
  return port.direction !== "passthrough" && (NETWORK_SIGNAL_TYPES.has(port.signalType) || port.signalType === "fiber") && port.signalType !== "hdbaset";
}

const AP_TYPEN = new Set(["access-point", "network-wifi"]);

function data(n: SchematicNode | undefined): DeviceData | undefined {
  return n?.type === "device" ? (n.data as DeviceData) : undefined;
}

/** A switch the automatic handles (not an AMP-run JAP switch). */
function normalerSwitch(d: DeviceData | undefined): boolean {
  return !!d && istSwitch(d) && !d.switchConfig?.japAmp;
}

function zieht(d: DeviceData, port: Port | undefined): boolean {
  if (port?.poeDrawW || port?.poeUnbekannt) return true;
  return !d.ports.some((p) => p.poeDrawW) && !!d.poeDrawW;
}

interface Bedarf {
  trunk: boolean;
  untagged?: string;
  tagged: string[];
  poe: boolean;
}

export interface SwitchKontext {
  netz: NetzwerkEinstellungen;
  idx: NetzIndex;
  byId: Map<string, SchematicNode>;
  /** Switch node id → distance from its core (0 = core). */
  tiefe: Map<string, number>;
  /** Switch node id → its parent towards the core. */
  eltern: Map<string, string>;
  /** Switch node id → VLAN keys needed at it and everything behind it (away from the core). */
  dahinter: Map<string, Set<string>>;
  steuerung?: string;
  /** VLAN keys of profiles that run on own switches only (JAP VLAN-switching). */
  nurEigene: Set<string>;
}

function bedarfAmEnde(ctx: SwitchKontext, ende: NetzEnde): Bedarf | undefined {
  const d = data(ctx.byId.get(ende.nodeId));
  if (!d) return undefined;
  const port = d.ports.find((p) => p.id === ende.portId);
  if (istSwitch(d) && d.switchConfig?.japAmp) {
    // The JAP switch's uplink sits in Steuerung with a fixed IP; the JAP network stays on it.
    return { trunk: false, untagged: ctx.steuerung, tagged: [], poe: false };
  }
  const nc = port?.networkConfig;
  const eigen = nc?.vlanKey;
  const extra = (nc?.tagged ?? []).filter((k) => !ctx.nurEigene.has(k));
  if (AP_TYPEN.has(d.deviceType)) {
    const nativ = ctx.netz.wlanNativIn ?? ctx.steuerung ?? eigen;
    const alle = [...new Set([eigen, ...extra].filter((k): k is string => !!k && k !== nativ))];
    return { trunk: true, untagged: nativ, tagged: alle, poe: zieht(d, port) };
  }
  if (extra.length > 0) {
    const nativ = eigen ?? managementKey(ctx);
    return { trunk: true, untagged: nativ, tagged: [...new Set(extra.filter((k) => k !== nativ))], poe: zieht(d, port) };
  }
  return { trunk: false, untagged: eigen && !ctx.nurEigene.has(eigen) ? eigen : undefined, tagged: [], poe: zieht(d, port) };
}

function managementKey(ctx: SwitchKontext, sw?: DeviceData): string | undefined {
  return sw?.switchConfig?.managementVlan ?? ctx.netz.vlans.find((v) => v.profil === "management")?.key;
}

/** The core of a group of linked switches: a router, else the customer's switch, else the best-linked one. */
function kernWaehlen(ids: string[], links: Map<string, Set<string>>, byId: Map<string, SchematicNode>, reihenfolge: Map<string, number>): string {
  const rang = (id: string): [number, number, number, number] => {
    const d = data(byId.get(id))!;
    return [
      d.deviceType === "network-router" ? 0 : 1,
      d.switchConfig?.betreutVon === "kunde" ? 0 : 1,
      -(links.get(id)?.size ?? 0),
      reihenfolge.get(id) ?? 0,
    ];
  };
  return [...ids].sort((a, b) => {
    const ra = rang(a);
    const rb = rang(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return 0;
  })[0];
}

/** Everything the automatic and the checks need about the switches of a drawing. */
export function switchKontext(nodes: readonly SchematicNode[], edges: readonly ConnectionEdge[], netz: NetzwerkEinstellungen, idx?: NetzIndex): SwitchKontext {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const index = idx ?? netzIndex(nodes, edges);
  const nurEigene = new Set(netz.vlans.filter((v) => profilVon(netz, v.profil)?.eigeneSwitches).map((v) => v.key));
  const ctx: SwitchKontext = {
    netz, idx: index, byId,
    tiefe: new Map(), eltern: new Map(), dahinter: new Map(),
    steuerung: netz.vlans.find((v) => v.profil === "steuerung")?.key,
    nurEigene,
  };
  const switches = nodes.filter((n) => normalerSwitch(data(n))).map((n) => n.id);
  const reihenfolge = new Map(nodes.map((n, i) => [n.id, i]));
  const links = new Map<string, Set<string>>();
  const lokal = new Map<string, Set<string>>();
  for (const id of switches) {
    const d = data(byId.get(id))!;
    const set = new Set<string>();
    const mgmt = managementKey(ctx, d);
    if (mgmt) set.add(mgmt);
    for (const p of d.ports) {
      if (!istSwitchNetzPort(p)) continue;
      for (const g of index.gegenstellen(id, p.id)) {
        if (normalerSwitch(data(byId.get(g.ende.nodeId)))) {
          if (g.ende.nodeId !== id) {
            const l = links.get(id) ?? new Set<string>();
            l.add(g.ende.nodeId);
            links.set(id, l);
          }
          continue;
        }
        const b = bedarfAmEnde(ctx, g.ende);
        if (b?.untagged) set.add(b.untagged);
        for (const k of b?.tagged ?? []) set.add(k);
      }
    }
    lokal.set(id, set);
  }
  // Breadth-first from each group's core: depth and parent of every switch.
  const offen = new Set(switches);
  while (offen.size > 0) {
    const gruppe: string[] = [];
    const stapel = [offen.values().next().value as string];
    while (stapel.length) {
      const id = stapel.pop()!;
      if (!offen.has(id)) continue;
      offen.delete(id);
      gruppe.push(id);
      for (const n of links.get(id) ?? []) if (offen.has(n)) stapel.push(n);
    }
    const kern = kernWaehlen(gruppe, links, byId, reihenfolge);
    ctx.tiefe.set(kern, 0);
    const reihe = [kern];
    for (let i = 0; i < reihe.length; i++) {
      const id = reihe[i];
      for (const n of [...(links.get(id) ?? [])].sort((a, b) => (reihenfolge.get(a) ?? 0) - (reihenfolge.get(b) ?? 0))) {
        if (ctx.tiefe.has(n)) continue;
        ctx.tiefe.set(n, ctx.tiefe.get(id)! + 1);
        ctx.eltern.set(n, id);
        reihe.push(n);
      }
    }
    // What each switch and its subtree need, deepest first.
    for (const id of [...reihe].reverse()) {
      const set = new Set(lokal.get(id));
      for (const [kind, elter] of ctx.eltern) if (elter === id) for (const k of ctx.dahinter.get(kind) ?? []) set.add(k);
      ctx.dahinter.set(id, set);
    }
  }
  return ctx;
}

const sortiert = (keys: Iterable<string>, netz: NetzwerkEinstellungen) => {
  const reihe = new Map(netz.vlans.map((v, i) => [v.key, i]));
  return [...keys].sort((a, b) => (reihe.get(a) ?? 999) - (reihe.get(b) ?? 999) || a.localeCompare(b));
};

/** The automatic's setting for one switch port. */
export function automatikFuer(ctx: SwitchKontext, nodes: readonly SchematicNode[], switchId: string, port: Port): SwitchPortConfig {
  const g = ctx.idx.gegenstellen(switchId, port.id)[0];
  if (!g) {
    return ctx.netz.freiePorts === "steuerung" && ctx.steuerung
      ? { modus: "access", untagged: ctx.steuerung, poe: "auto", beschreibung: "Reserve" }
      : { modus: "aus" };
  }
  const fern = ctx.byId.get(g.ende.nodeId);
  const fd = data(fern)!;
  const raum = getRoomLabel(nodes as SchematicNode[], fern?.parentId as string | undefined);
  const beschreibung = [fd.label, raum].filter(Boolean).join(" · ");
  if (normalerSwitch(fd)) {
    const uplink = ctx.eltern.get(switchId) === g.ende.nodeId;
    // The set behind the link: this side when we are the child, the far side when it is;
    // a second (redundant) link between two branches carries both.
    const vlans = new Set<string>();
    const dazu = (id: string) => { for (const k of ctx.dahinter.get(id) ?? []) vlans.add(k); };
    if (uplink) dazu(switchId);
    else if (ctx.eltern.get(g.ende.nodeId) === switchId) dazu(g.ende.nodeId);
    else { dazu(switchId); dazu(g.ende.nodeId); }
    // Native = management VLAN (as the spec has it for every multi-VLAN far end), the rest tagged.
    const nativ = managementKey(ctx);
    if (nativ) vlans.delete(nativ);
    const cfg: SwitchPortConfig = { modus: "trunk", ...(nativ ? { untagged: nativ } : {}), tagged: sortiert(vlans, ctx.netz), poe: zieht(fd, fd.ports.find((p) => p.id === g.ende.portId)) ? "an" : "auto", beschreibung };
    if (uplink) cfg.uplink = true;
    return cfg;
  }
  const b = bedarfAmEnde(ctx, g.ende)!;
  const cfg: SwitchPortConfig = { modus: b.trunk ? "trunk" : "access", poe: b.poe ? "an" : "auto", beschreibung };
  if (b.untagged) cfg.untagged = b.untagged;
  if (b.trunk) cfg.tagged = sortiert(b.tagged, ctx.netz);
  return cfg;
}

const gleich = (a: SwitchPortConfig | undefined, b: SwitchPortConfig | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Writes the automatic's setting into every switch port not set by hand. Only while the
 * drawing's VLAN table is in use. Returns the input array when nothing changes.
 */
export function switchPortsAbleiten(
  nodes: SchematicNode[],
  edges: readonly ConnectionEdge[],
  netz: NetzwerkEinstellungen,
): { nodes: SchematicNode[]; geaendert: boolean } {
  if (!netzwerkAktiv(netz) || !nodes.some((n) => normalerSwitch(data(n)))) return { nodes, geaendert: false };
  const ctx = switchKontext(nodes, edges, netz);
  let geaendert = false;
  const out = nodes.map((n) => {
    const d = data(n);
    if (!normalerSwitch(d)) return n;
    let ports: Port[] | undefined;
    d!.ports.forEach((p, i) => {
      if (!istSwitchNetzPort(p) || p.switchPort?.manuell) return;
      const cfg = automatikFuer(ctx, nodes, n.id, p);
      if (gleich(p.switchPort, cfg)) return;
      ports ??= [...d!.ports];
      ports[i] = { ...p, switchPort: cfg };
    });
    if (!ports) return n;
    geaendert = true;
    return { ...n, data: { ...d!, ports } } as SchematicNode;
  });
  return geaendert ? { nodes: out, geaendert } : { nodes, geaendert: false };
}

/** A row of a switch's port table (device editor, report, export, MCP). */
export interface SwitchTabellenZeile {
  portId: string;
  label: string;
  gegenstelle: string;
  modus: SwitchPortConfig["modus"];
  untagged?: string;
  tagged?: string[] | "alle";
  poe?: SwitchPortConfig["poe"];
  uplink?: boolean;
  lag?: string;
  beschreibung?: string;
  manuell?: boolean;
  linkSpeed?: string;
}

export function switchTabelle(ctx: SwitchKontext, switchId: string): SwitchTabellenZeile[] {
  const d = data(ctx.byId.get(switchId));
  if (!d) return [];
  return d.ports.filter(istSwitchNetzPort).map((p) => {
    const g = ctx.idx.gegenstellen(switchId, p.id)[0];
    const fd = g ? data(ctx.byId.get(g.ende.nodeId)) : undefined;
    const fp = g ? fd?.ports.find((x) => x.id === g.ende.portId) : undefined;
    const sp = p.switchPort ?? { modus: "aus" as const };
    return {
      portId: p.id,
      label: p.label,
      gegenstelle: fd ? (fd.ports.filter((x) => istSwitchNetzPort(x)).length > 1 && fp ? `${fd.label} (${fp.label})` : fd.label) : "",
      modus: sp.modus,
      untagged: sp.untagged,
      tagged: sp.tagged,
      poe: sp.poe,
      uplink: sp.uplink,
      lag: sp.lag,
      beschreibung: sp.beschreibung,
      manuell: sp.manuell,
      linkSpeed: p.linkSpeed,
    };
  });
}

/** "Steuerung (10)" — a VLAN key as people read it; the key itself when the table lacks it. */
export function vlanAnzeige(netz: NetzwerkEinstellungen, key: string | undefined): string {
  if (!key) return "";
  const v = netz.vlans.find((x) => x.key === key);
  if (!v) return `${key}?`;
  return v.nummer !== undefined ? `${v.name} (${v.nummer})` : v.name;
}

/** The numbers of a set of VLAN keys, for the switch's own configuration ("10, 20, 30"). */
export function vlanNummern(netz: NetzwerkEinstellungen, keys: string[] | "alle" | undefined): string {
  if (keys === "alle") return "alle";
  return (keys ?? []).map((k) => netz.vlans.find((v) => v.key === k)?.nummer ?? `${k}?`).join(", ");
}
