/**
 * FACE: the network checks of a drawing (SPEC-netzwerk-vlan.md, G). The same rules as Odoo's
 * face_netzplan (`_run_checks`, `_check_jap_vlan`, verteiler `_compute_sums`); Odoo checks
 * again before anything goes to the customer. Pure: the Netzwerk report tab and check_layout
 * both call it. Runs only while the drawing has a VLAN table.
 */

import type { ConnectionEdge, DeviceData, NetzwerkEinstellungen, NetzwerkVlan, Port, SchematicNode, SwitchPortConfig } from "./types";
import { istEndgeraet, istJapGeraet, istNetzwerkPort, netzwerkAktiv, profilVon, vlanTechnik } from "./netzwerk";
import { netzIndex } from "./netzTopologie";
import { computePoeBudget } from "./networkReport";
import { istSwitchNetzPort, switchKontext, type SwitchKontext } from "./switchPorts";
import { t } from "./i18n";

export interface NetzBefund {
  stufe: "fehler" | "warnung";
  /** Stable code for tests and MCP. */
  code: string;
  text: string;
  nodeId?: string;
  portId?: string;
  vlanKey?: string;
}

/** AMP addresses at most 101 encoders (VLANs 101–201). */
export const JAP_AMP_MAX_ENCODER = 101;
/** Mbit/s per encoder: Omega/Ultra (3G) and MaxColor. */
export const JAP_MBPS_OMEGA = 500;
export const JAP_MBPS_MAXCOLOR = 950;
/** Share of an uplink JAP may fill. */
export const JAP_UPLINK_ANTEIL = 0.7;
/** PoE reserve on top of the load. */
export const POE_RESERVE = 0.2;
/** The JAP network AMP sets up in VLAN-switching. */
export const JAP_NETZ = "172.27.0.0/16";
/** Switch families JAP approves for AMP (KB 429, 11/2026). */
export const JAP_FAMILIEN_FREIGEGEBEN = new Set(["luxul", "netgear", "tplink", "cisco", "ruckus"]);

function data(n: SchematicNode | undefined): DeviceData | undefined {
  return n?.type === "device" ? (n.data as DeviceData) : undefined;
}

function modellText(d: DeviceData): string {
  return [d.model, d.modelNumber, d.label].filter(Boolean).join(" ").toLowerCase();
}

/** Encoder, decoder or neither — by type, for the generic AV-over-IP type by model (as Odoo). */
export function japRolle(d: DeviceData): "encoder" | "decoder" | undefined {
  if (!istJapGeraet(d)) return undefined;
  if (d.deviceType === "avoip-encoder") return "encoder";
  if (d.deviceType === "avoip-decoder") return "decoder";
  const m = modellText(d);
  if (/\brx\b|-rx|receiver|decoder|empf/.test(m)) return "decoder";
  if (/\btx\b|-tx|transmitter|encoder|sender/.test(m)) return "encoder";
  return undefined;
}

/** Bandwidth an encoder puts on the network. */
export function japMbps(d: DeviceData): number {
  return /omega|ultra|\b3g/.test(modellText(d)) ? JAP_MBPS_OMEGA : JAP_MBPS_MAXCOLOR;
}

/** "1G" → 1, "2.5G" → 2.5, "100M" → 0.1; undefined counts as 1 Gbit/s (as Odoo). */
export function gbit(speed: string | undefined): number {
  const m = /^(\d+(?:\.\d+)?)\s*([GM])/i.exec(speed ?? "");
  if (!m) return 1;
  return m[2].toUpperCase() === "M" ? Number(m[1]) / 1000 : Number(m[1]);
}

// --- IPv4 -------------------------------------------------------------------------------------

function ipZahl(ip: string): number | undefined {
  const teile = ip.trim().split(".");
  if (teile.length !== 4) return undefined;
  let n = 0;
  for (const s of teile) {
    if (!/^\d{1,3}$/.test(s) || Number(s) > 255) return undefined;
    n = n * 256 + Number(s);
  }
  return n;
}

export interface Netz { basis: number; praefix: number }

/** "10.0.20.0/24" → network; undefined when not a valid IPv4 network with host bits clear. */
export function netzLesen(cidr: string | undefined): Netz | undefined {
  const m = /^\s*([\d.]+)\s*\/\s*(\d{1,2})\s*$/.exec(cidr ?? "");
  if (!m) return undefined;
  const basis = ipZahl(m[1]);
  const praefix = Number(m[2]);
  if (basis === undefined || praefix > 32) return undefined;
  const groesse = 2 ** (32 - praefix);
  if (basis % groesse !== 0) return undefined;
  return { basis, praefix };
}

const groesse = (n: Netz) => 2 ** (32 - n.praefix);
export function netzeUeberlappen(a: Netz, b: Netz): boolean {
  return a.basis < b.basis + groesse(b) && b.basis < a.basis + groesse(a);
}
function imNetz(ip: number, n: Netz): boolean {
  return ip >= n.basis && ip < n.basis + groesse(n);
}

/** ".2–.49" or "10.0.10.2-10.0.10.49" → absolute range within the VLAN's subnet. */
export function festeIpsBereich(text: string | undefined, netz: Netz | undefined): [number, number] | undefined {
  const m = /^\s*([\d.]+)\s*[–—-]\s*([\d.]+)\s*$/.exec(text ?? "");
  if (!m) return undefined;
  const ende = (s: string) => {
    const voll = ipZahl(s);
    if (voll !== undefined) return voll;
    const host = /^\.?(\d{1,3})$/.exec(s);
    return host && netz ? netz.basis + Number(host[1]) : undefined;
  };
  const von = ende(m[1]);
  const bis = ende(m[2]);
  return von !== undefined && bis !== undefined ? [Math.min(von, bis), Math.max(von, bis)] : undefined;
}

// --- checks -----------------------------------------------------------------------------------

function traegt(sp: SwitchPortConfig | undefined, key: string): boolean {
  if (!sp || sp.modus === "aus") return false;
  if (sp.untagged === key) return true;
  return sp.modus === "trunk" && (sp.tagged === "alle" || (sp.tagged ?? []).includes(key));
}

/** The ports of switch `a` whose run ends at switch `b`. */
function linkPorts(ctx: SwitchKontext, a: string, b: string): Port[] {
  const d = data(ctx.byId.get(a));
  if (!d) return [];
  return d.ports.filter((p) => istSwitchNetzPort(p) && ctx.idx.gegenstellen(a, p.id).some((g) => g.ende.nodeId === b));
}

export function netzPruefung(
  nodes: readonly SchematicNode[],
  edges: readonly ConnectionEdge[],
  netz: NetzwerkEinstellungen | undefined,
): NetzBefund[] {
  if (!netz || !netzwerkAktiv(netz)) return [];
  const out: NetzBefund[] = [];
  const fehler = (code: string, text: string, x: Partial<NetzBefund> = {}) => out.push({ stufe: "fehler", code, text, ...x });
  const warnung = (code: string, text: string, x: Partial<NetzBefund> = {}) => out.push({ stufe: "warnung", code, text, ...x });
  const idx = netzIndex(nodes, edges);
  const ctx = switchKontext(nodes, edges, netz, idx);
  const vlanVon = new Map(netz.vlans.map((v) => [v.key, v]));
  const technik = (key: string | undefined) => {
    const v = key ? vlanVon.get(key) : undefined;
    return v ? vlanTechnik(netz, v) : undefined;
  };
  const vlanVlan = netz.japBetrieb === "vlan";
  const geraete = nodes.filter((n) => n.type === "device").map((n) => ({ n, d: n.data as DeviceData }));
  const name = (d: DeviceData, p?: Port) => (p ? `${d.label} (${p.label})` : d.label);

  // VLAN table: numbers, subnets.
  const nummern = new Map<number, NetzwerkVlan[]>();
  for (const v of netz.vlans) if (v.nummer !== undefined) nummern.set(v.nummer, [...(nummern.get(v.nummer) ?? []), v]);
  for (const [nr, vs] of nummern) {
    if (vs.length > 1) fehler("vlan-nummer-doppelt", t("VLAN number {nr} is used twice: {names}.", { nr, names: vs.map((v) => v.name).join(", ") }), { vlanKey: vs[1].key });
  }
  const netze: { v: NetzwerkVlan; n: Netz }[] = [];
  for (const v of netz.vlans) {
    if (!v.subnetz || v.bestehendesNetz) continue;
    const praefix = profilVon(netz, v.profil)?.praefix ?? 24;
    const n = netzLesen(v.subnetz);
    if (!n) fehler("subnetz-ungueltig", t("VLAN {name}: {net} is not a valid network (e.g. 10.0.20.0/{prefix}).", { name: v.name, net: v.subnetz, prefix: praefix }), { vlanKey: v.key });
    else if (n.praefix !== praefix) fehler("subnetz-praefix", t("VLAN {name}: the subnet must be a /{prefix}.", { name: v.name, prefix: praefix }), { vlanKey: v.key });
    if (n) netze.push({ v, n });
  }
  for (let i = 0; i < netze.length; i++) {
    for (let j = i + 1; j < netze.length; j++) {
      if (netzeUeberlappen(netze[i].n, netze[j].n)) {
        fehler("subnetz-ueberlappt", t("The subnets of {a} ({na}) and {b} ({nb}) overlap.", { a: netze[i].v.name, na: netze[i].v.subnetz!, b: netze[j].v.name, nb: netze[j].v.subnetz! }), { vlanKey: netze[j].v.key });
      }
    }
  }
  const japNetz = netzLesen(JAP_NETZ)!;
  if (vlanVlan && !netz.vlans.some((v) => profilVon(netz, v.profil)?.eigeneSwitches && v.subnetz)) {
    for (const { v, n } of netze) {
      if (netzeUeberlappen(n, japNetz)) fehler("subnetz-ueberlappt-jap", t("{name} ({net}) overlaps the JAP network {jap}.", { name: v.name, net: v.subnetz!, jap: JAP_NETZ }), { vlanKey: v.key });
    }
  }
  for (const v of netz.vlans) {
    if (v.bestehendesNetz && (vlanTechnik(netz, v) === "dante" || vlanTechnik(netz, v) === "jap")) {
      fehler("bestehendes-netz", t("{name}: Dante and JAP need a VLAN of their own; the existing network will not do.", { name: v.name }), { vlanKey: v.key });
    }
  }

  // End device ports.
  for (const { n, d } of geraete) {
    if (!istEndgeraet(d)) continue;
    const jap = istJapGeraet(d);
    for (const p of d.ports) {
      if (!istNetzwerkPort(p)) continue;
      const nc = p.networkConfig;
      const key = nc?.vlanKey;
      const angeschlossen = idx.gegenstellen(n.id, p.id).length > 0;
      if (!key) {
        if (angeschlossen) fehler("port-ohne-vlan", t("{device}: network port without a VLAN.", { device: name(d, p) }), { nodeId: n.id, portId: p.id });
        continue;
      }
      const v = vlanVon.get(key);
      if (!v) {
        fehler("vlan-unbekannt", t("{device}: VLAN \"{key}\" is not in the VLAN table.", { device: name(d, p), key }), { nodeId: n.id, portId: p.id, vlanKey: key });
        continue;
      }
      const tech = technik(key);
      const exklusiv = !!profilVon(netz, v.profil)?.exklusiv || !!profilVon(netz, v.profil)?.eigeneSwitches;
      if (jap && tech !== "jap") {
        fehler("jap-falsches-vlan", t("{device}: JAP devices need a VLAN of their own (jumbo frames), not {vlan}.", { device: name(d, p), vlan: v.name }), { nodeId: n.id, portId: p.id, vlanKey: key });
      } else if (!jap && (tech === "jap" || exklusiv)) {
        fehler("fremdgeraet-jap", t("{device}: no other devices are allowed in the JAP VLAN {vlan}.", { device: name(d, p), vlan: v.name }), { nodeId: n.id, portId: p.id, vlanKey: key });
      }
      if (p.signalType === "dante" && tech !== "dante") {
        fehler("dante-falsches-vlan", t("{device}: a Dante port belongs in the Dante VLAN, not {vlan}.", { device: name(d, p), vlan: v.name }), { nodeId: n.id, portId: p.id, vlanKey: key });
      }
      // Fixed IP inside the VLAN's subnet and its range for fixed addresses.
      if (nc?.ip && !nc.dhcp) {
        const ip = ipZahl(nc.ip);
        const sn = netzLesen(v.subnetz);
        if (ip !== undefined && sn) {
          const bereich = festeIpsBereich(v.festeIps, sn);
          if (!imNetz(ip, sn)) warnung("ip-ausserhalb-netz", t("{device}: {ip} is outside {vlan} ({net}).", { device: name(d, p), ip: nc.ip, vlan: v.name, net: v.subnetz! }), { nodeId: n.id, portId: p.id, vlanKey: key });
          else if (bereich && (ip < bereich[0] || ip > bereich[1])) warnung("ip-ausserhalb-bereich", t("{device}: {ip} is outside the range for fixed addresses of {vlan} ({range}).", { device: name(d, p), ip: nc.ip, vlan: v.name, range: v.festeIps! }), { nodeId: n.id, portId: p.id, vlanKey: key });
        }
      }
    }
  }

  // Uplinks: every VLAN a switch port carries must reach the core over the uplink trunks.
  for (const [swId, elter] of ctx.eltern) {
    const d = data(ctx.byId.get(swId))!;
    const noetig = new Set<string>();
    // What this switch and the switches behind it actually set on their ports.
    const teilbaum = [swId];
    for (let i = 0; i < teilbaum.length; i++) for (const [k, e] of ctx.eltern) if (e === teilbaum[i]) teilbaum.push(k);
    for (const id of teilbaum) {
      const sd = data(ctx.byId.get(id))!;
      for (const p of sd.ports) {
        if (!istSwitchNetzPort(p) || !p.switchPort || p.switchPort.uplink) continue;
        const g = idx.gegenstellen(id, p.id)[0];
        if (!g || teilbaum.includes(g.ende.nodeId) || g.ende.nodeId === elter) continue;
        const sp = p.switchPort;
        if (sp.modus === "aus") continue;
        if (sp.untagged) noetig.add(sp.untagged);
        if (sp.modus === "trunk" && Array.isArray(sp.tagged)) for (const k of sp.tagged) noetig.add(k);
      }
    }
    const hoch = linkPorts(ctx, swId, elter);
    const runter = linkPorts(ctx, elter, swId);
    const ed = data(ctx.byId.get(elter))!;
    for (const key of noetig) {
      if (ctx.nurEigene.has(key) || !vlanVon.has(key)) continue;
      const fehltHoch = hoch.length > 0 && !hoch.some((p) => traegt(p.switchPort, key));
      const fehltRunter = runter.length > 0 && !runter.some((p) => traegt(p.switchPort, key));
      if (fehltHoch || fehltRunter) {
        const port = fehltHoch ? hoch[0] : runter[0];
        fehler("uplink-ohne-vlan", t("Uplink {a} → {b}: {vlan} is missing on the trunk ({port}), but needed behind it.", { a: d.label, b: ed.label, vlan: vlanVon.get(key)!.name, port: port.label }), { nodeId: fehltHoch ? swId : elter, portId: port.id, vlanKey: key });
      }
    }
  }

  // JAP.
  const jap = geraete.filter(({ d }) => istJapGeraet(d));
  const encoder = jap.filter(({ d }) => japRolle(d) === "encoder");
  const switchVon = (nodeId: string, d: DeviceData) => {
    for (const p of d.ports) {
      const sp = idx.switchPort(nodeId, p.id);
      if (sp) return sp.switchNodeId;
    }
    return undefined;
  };
  if (vlanVlan) {
    if (encoder.length > JAP_AMP_MAX_ENCODER) fehler("jap-zu-viele-encoder", t("VLAN-switching: {n} encoders, AMP handles at most {max} (VLANs 101–201).", { n: encoder.length, max: JAP_AMP_MAX_ENCODER }));
    for (const { n, d } of jap) {
      const sw = switchVon(n.id, d);
      const sd = sw ? data(ctx.byId.get(sw)) : undefined;
      if (sd && !sd.switchConfig?.japAmp) fehler("jap-ohne-amp-switch", t("{device}: in VLAN-switching JAP devices go on a JAP switch (AMP) only, not {switch}.", { device: d.label, switch: sd.label }), { nodeId: n.id });
    }
    const ampSwitches = geraete.filter(({ d }) => d.switchConfig?.japAmp);
    const familien = new Set(ampSwitches.map(({ d }) => d.switchConfig?.japFamilie).filter((f): f is NonNullable<typeof f> => !!f));
    if (familien.size > 1) fehler("jap-familien", t("All JAP switches must be from the same family ({families}).", { families: [...familien].join(", ") }));
    for (const { n, d } of ampSwitches) {
      if (!JAP_FAMILIEN_FREIGEGEBEN.has(d.switchConfig?.japFamilie ?? "")) {
        warnung("jap-switch-nicht-freigegeben", t("{switch}: not approved by Just Add Power for AMP VLAN-switching (UniFi is not). Settle before ordering.", { switch: d.label }), { nodeId: n.id });
      }
    }
    if (jap.length > 0 && ampSwitches.length === 0) warnung("jap-kein-amp-switch", t("JAP VLAN-switching: mark a switch as \"JAP switch (AMP)\" and connect the JAP devices to it."));
  }

  // JAP load on uplinks (as Odoo: own encoders, plus every other encoder where decoders sit).
  const encoderJeSwitch = new Map<string, number>();
  const decoderAn = new Set<string>();
  let encoderGesamt = 0;
  for (const { n, d } of jap) {
    const sw = switchVon(n.id, d);
    const rolle = japRolle(d);
    if (rolle === "encoder") {
      encoderGesamt += japMbps(d);
      if (sw) encoderJeSwitch.set(sw, (encoderJeSwitch.get(sw) ?? 0) + japMbps(d));
    } else if (rolle === "decoder" && sw) decoderAn.add(sw);
  }
  for (const sw of new Set([...encoderJeSwitch.keys(), ...decoderAn])) {
    const sd = data(ctx.byId.get(sw));
    if (!sd) continue;
    const eigen = encoderJeSwitch.get(sw) ?? 0;
    const last = eigen + (decoderAn.has(sw) ? encoderGesamt - eigen : 0);
    const uplink = sd.ports.find((p) => p.switchPort?.uplink) ?? (ctx.eltern.has(sw) ? linkPorts(ctx, sw, ctx.eltern.get(sw)!)[0] : undefined);
    if (!uplink && !ctx.eltern.has(sw)) continue; // the core: nothing above it to fill
    const grenze = Math.round(gbit(uplink?.linkSpeed) * 1000 * JAP_UPLINK_ANTEIL);
    if (last > grenze) warnung("jap-uplink-last", t("{switch}: JAP load {mbps} Mbit/s is over 70 % of the uplink ({limit} Mbit/s).", { switch: sd.label, mbps: last, limit: grenze }), { nodeId: sw, portId: uplink?.id });
  }

  // IGMP querier: exactly one per multicast VLAN in use.
  const benutzt = new Set<string>();
  for (const { d } of geraete) for (const p of d.ports) if (p.networkConfig?.vlanKey) benutzt.add(p.networkConfig.vlanKey);
  for (const v of netz.vlans) {
    const tech = vlanTechnik(netz, v);
    const multicast = tech === "dante" || (tech === "jap" && !vlanVlan && !profilVon(netz, v.profil)?.eigeneSwitches);
    if (!multicast || !benutzt.has(v.key)) continue;
    const querier = geraete.filter(({ d }) => d.switchConfig?.igmpQuerierFuer?.includes(v.key));
    if (querier.length === 0) warnung("kein-querier", t("No IGMP querier for {vlan}: tick it at exactly one switch.", { vlan: v.name }), { vlanKey: v.key });
    else if (querier.length > 1) warnung("zwei-querier", t("{vlan} has {n} IGMP queriers ({switches}); one is enough.", { vlan: v.name, n: querier.length, switches: querier.map(({ d }) => d.label).join(", ") }), { vlanKey: v.key, nodeId: querier[1].n.id });
  }

  // PoE with 20 % reserve.
  for (const row of computePoeBudget(nodes as SchematicNode[], edges as ConnectionEdge[])) {
    if (row.budgetW > 0 && row.loadW * (1 + POE_RESERVE) > row.budgetW) {
      warnung("poe-reserve", t("{switch}: PoE {load} W plus 20 % reserve exceeds the budget of {budget} W.", { switch: row.deviceLabel, load: Math.round(row.loadW * 10) / 10, budget: row.budgetW }), { nodeId: row.nodeId });
    }
  }

  return out;
}
