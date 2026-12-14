/**
 * FACE: the drawing's VLAN table and how ports point into it (SPEC-netzwerk-vlan.md, A, B, F).
 *
 * The one rule everything here keeps: a port names its VLAN by the table entry's fixed `key`,
 * never by its number. `PortNetworkConfig.vlan` is only the number shown next to it, derived
 * from the key on load and after every change of the table — so when the customer's IT turns
 * "Steuerung" from VLAN 10 into 120, one table entry changes and every port follows.
 *
 * Pure functions over nodes and the network block; the store wires them in.
 */

import type {
  DeviceData,
  FloorplanPage,
  NetzwerkEinstellungen,
  NetzwerkVlan,
  OdooVlanProfil,
  Port,
  RoomData,
  SchematicNode,
  SchematicPage,
  SignalType,
} from "./types";
import { NETWORK_SIGNAL_TYPES } from "./connectorTypes";
import { DEVICE_TYPE_TO_CATEGORY } from "./deviceTypeCategories";
import { geschossAusName } from "./steigepunkte";
import { planRaumJeGeraet } from "./raeume";

/**
 * The profiles Odoo's face_netzplan ships (data/vlan_profiles.xml, 14.12.2026). Used until the
 * catalog has been fetched from Odoo (`netzwerk.odooProfile`), and as its fallback.
 */
export const EINGEBAUTE_PROFILE: readonly OdooVlanProfil[] = [
  { code: "steuerung", name: "Steuerung", nummer: 10, subnetz: "10.0.10.0/24", praefix: 24, technik: "generic", mtu: "1500", igmp: "optional", dhcp: "kunde", internet: true },
  { code: "dante_primary", name: "Dante Primary", nummer: 20, subnetz: "10.0.20.0/24", praefix: 24, technik: "dante", mtu: "1500", igmp: "required", dhcp: "kunde" },
  { code: "dante_secondary", name: "Dante Secondary", nummer: 21, subnetz: "10.0.21.0/24", praefix: 24, technik: "dante", mtu: "1500", igmp: "required", dhcp: "kunde" },
  { code: "kamera", name: "Kamera", nummer: 30, subnetz: "10.0.30.0/24", praefix: 24, technik: "video_cctv", mtu: "1500", igmp: "optional", dhcp: "kunde" },
  { code: "jap", name: "JAP AVoIP", nummer: 40, subnetz: "10.0.40.0/24", praefix: 24, technik: "jap", mtu: "jumbo", igmp: "required", dhcp: "keins", exklusiv: true },
  { code: "jap_vlan", name: "JAP VLAN-Switching", nummer: 100, subnetz: "172.27.0.0/16", subnetzVorbelegen: true, praefix: 16, technik: "jap", mtu: "jumbo", igmp: "off", dhcp: "keins", exklusiv: true, eigeneSwitches: true },
  { code: "management", name: "Management", nummer: 99, subnetz: "10.0.99.0/24", praefix: 24, technik: "management", mtu: "1500", igmp: "off", dhcp: "statisch", internet: true },
];

export function leeresNetzwerk(): NetzwerkEinstellungen {
  return { vlans: [] };
}

/** The profile catalog in force: Odoo's when fetched, else the built-in one. */
export function profilKatalog(netz: NetzwerkEinstellungen | undefined): readonly OdooVlanProfil[] {
  const odoo = netz?.odooProfile?.profile;
  return odoo && odoo.length > 0 ? odoo : EINGEBAUTE_PROFILE;
}

export function profilVon(netz: NetzwerkEinstellungen | undefined, code: string): OdooVlanProfil | undefined {
  return profilKatalog(netz).find((p) => p.code === code) ?? EINGEBAUTE_PROFILE.find((p) => p.code === code);
}

/** The technology of a VLAN, through its profile ("generic" when the profile is unknown). */
export function vlanTechnik(netz: NetzwerkEinstellungen | undefined, vlan: NetzwerkVlan): NonNullable<OdooVlanProfil["technik"]> {
  return profilVon(netz, vlan.profil)?.technik ?? "generic";
}

/** Signals whose ports live in a VLAN. HDBaseT runs on the network's cable, not on its switches. */
export function istVlanSignal(signal: SignalType | string): boolean {
  return NETWORK_SIGNAL_TYPES.has(signal as SignalType) && signal !== "hdbaset";
}

/** A port that belongs in a VLAN: a network signal, not unticked as "addressable". */
export function istNetzwerkPort(port: Port): boolean {
  return istVlanSignal(port.signalType) && port.addressable !== false;
}

/** Device types that carry the network rather than sit in it. Their ports get no VLAN. */
const INFRASTRUKTUR = new Set(["network-switch", "network-router", "patch-panel", "wall-plate"]);
export const SWITCH_TYPEN: ReadonlySet<string> = new Set(["network-switch", "network-router"]);

export function istSwitch(data: Pick<DeviceData, "deviceType">): boolean {
  return SWITCH_TYPEN.has(data.deviceType);
}

/** A device whose network ports are end points (not switch, router, patch panel, wall plate). */
export function istEndgeraet(data: DeviceData): boolean {
  return !INFRASTRUKTUR.has(data.deviceType) && !data.isCableAccessory;
}

const JAP_TYPEN = new Set(["av-over-ip", "avoip-encoder", "avoip-decoder"]);
export function istJapGeraet(data: Pick<DeviceData, "deviceType">): boolean {
  return JAP_TYPEN.has(data.deviceType);
}

const KAMERA_TYPEN = new Set(["ip-camera", "turret-camera", "nvr", "intercom"]);
const KAMERA_KATEGORIEN = new Set(["Security", "Intercom"]);
function istKameraOderSprechstelle(data: DeviceData): boolean {
  if (KAMERA_TYPEN.has(data.deviceType)) return true;
  const kat = data.category ?? DEVICE_TYPE_TO_CATEGORY[data.deviceType];
  return kat !== undefined && KAMERA_KATEGORIEN.has(kat);
}

/** Which profile a port starts in (SPEC B, „Vorbelegung“). */
export function vorbelegungsProfil(data: DeviceData, port: Port, netz: NetzwerkEinstellungen | undefined): string {
  if (port.signalType === "dante") return port.danteNetz === "secondary" ? "dante_secondary" : "dante_primary";
  if (istJapGeraet(data)) return netz?.japBetrieb === "vlan" ? "jap_vlan" : "jap";
  if (istKameraOderSprechstelle(data)) return "kamera";
  return "steuerung";
}

/** A key no VLAN of the table has yet: the wish itself, else wish_2, wish_3 … */
export function freierSchluessel(vlans: readonly NetzwerkVlan[], wunsch: string): string {
  const belegt = new Set(vlans.map((v) => v.key));
  if (!belegt.has(wunsch)) return wunsch;
  for (let i = 2; ; i++) if (!belegt.has(`${wunsch}_${i}`)) return `${wunsch}_${i}`;
}

/** The profile's number, or the next one free above it — two VLANs never share a number. */
function freieNummer(vlans: readonly NetzwerkVlan[], wunsch: number | undefined): number | undefined {
  if (wunsch === undefined) return undefined;
  const belegt = new Set(vlans.map((v) => v.nummer).filter((n): n is number => n !== undefined));
  let n = wunsch;
  while (belegt.has(n) && n < 4094) n++;
  return belegt.has(n) ? undefined : n;
}

/** A new table entry from a profile, its values marked as suggestions. */
export function vlanAusProfil(netz: NetzwerkEinstellungen, code: string): NetzwerkVlan {
  const p = profilVon(netz, code);
  const vlan: NetzwerkVlan = {
    key: freierSchluessel(netz.vlans, code),
    profil: code,
    name: p?.name ?? code,
    quelle: "vorschlag",
  };
  const nummer = freieNummer(netz.vlans, p?.nummer);
  if (nummer !== undefined) vlan.nummer = nummer;
  if (p?.subnetzVorbelegen && p.subnetz) vlan.subnetz = p.subnetz;
  if (p?.dhcp) vlan.dhcp = p.dhcp;
  if (p?.internet) vlan.internet = true;
  return vlan;
}

/** The first VLAN of the table in a profile, created from the profile when there is none. */
function vlanFuerProfil(netz: NetzwerkEinstellungen, code: string): { netz: NetzwerkEinstellungen; vlan: NetzwerkVlan } {
  const da = netz.vlans.find((v) => v.profil === code);
  if (da) return { netz, vlan: da };
  const vlan = vlanAusProfil(netz, code);
  return { netz: { ...netz, vlans: [...netz.vlans, vlan] }, vlan };
}

/** The table is in use once it holds a VLAN; before that nothing gets pre-assigned. */
export function netzwerkAktiv(netz: NetzwerkEinstellungen | undefined): boolean {
  return (netz?.vlans.length ?? 0) > 0;
}

/** Profiles „Standard-VLANs“ adds: Steuerung, Dante Primary, Kamera, Management, JAP when there is JAP. */
export function standardProfile(nodes: readonly SchematicNode[], netz: NetzwerkEinstellungen | undefined): string[] {
  const codes = ["steuerung", "dante_primary", "kamera", "management"];
  const mitJap = nodes.some((n) => n.type === "device" && istJapGeraet(n.data as DeviceData));
  if (mitJap) codes.push(netz?.japBetrieb === "vlan" ? "jap_vlan" : "jap");
  return codes;
}

/** Adds the standard VLANs the table lacks (by profile). */
export function standardVlansErgaenzen(netz: NetzwerkEinstellungen, nodes: readonly SchematicNode[]): NetzwerkEinstellungen {
  let out = netz;
  for (const code of standardProfile(nodes, netz)) out = vlanFuerProfil(out, code).netz;
  return out;
}

export interface Vorbelegt {
  nodes: SchematicNode[];
  netz: NetzwerkEinstellungen;
  geaendert: boolean;
}

/**
 * Pre-assigns a VLAN to every network port of an end device whose `vlanKey` is empty —
 * only while the table is in use. `nur` limits it to some ports ("nodeId" = all of a
 * device, "nodeId:portId" = one port). A profile the table has no VLAN for gets one.
 */
export function vorbelegen(
  nodes: SchematicNode[],
  netz: NetzwerkEinstellungen,
  nur?: ReadonlySet<string>,
): Vorbelegt {
  if (!netzwerkAktiv(netz)) return { nodes, netz, geaendert: false };
  let out = netz;
  let geaendert = false;
  const neu = nodes.map((n) => {
    if (n.type !== "device") return n;
    const data = n.data as DeviceData;
    if (!Array.isArray(data?.ports) || !istEndgeraet(data)) return n;
    if (nur && !nur.has(n.id) && !data.ports.some((p) => nur.has(`${n.id}:${p.id}`))) return n;
    let portsNeu: Port[] | undefined;
    data.ports.forEach((port, i) => {
      if (!istNetzwerkPort(port) || port.networkConfig?.vlanKey) return;
      if (nur && !nur.has(n.id) && !nur.has(`${n.id}:${port.id}`)) return;
      const r = vlanFuerProfil(out, vorbelegungsProfil(data, port, out));
      out = r.netz;
      portsNeu ??= [...data.ports];
      const nc = { ...port.networkConfig, vlanKey: r.vlan.key };
      if (r.vlan.nummer !== undefined) nc.vlan = r.vlan.nummer;
      else delete nc.vlan;
      portsNeu[i] = { ...port, networkConfig: nc };
    });
    if (!portsNeu) return n;
    geaendert = true;
    return { ...n, data: { ...data, ports: portsNeu } } as SchematicNode;
  });
  return geaendert ? { nodes: neu, netz: out, geaendert } : { nodes, netz, geaendert: false };
}

/**
 * Brings every port in step with the table: a port with a `vlanKey` shows that VLAN's number;
 * a port that only carries a number (old drawing, CSV, a hand-typed value) gets the key of the
 * VLAN with that number — and where the table has none, a new entry `vlan<Nr>` in profile
 * Steuerung, marked as a suggestion. Returns the input arrays when nothing changes.
 */
export function vlanNummernAbgleichen(nodes: SchematicNode[], netz: NetzwerkEinstellungen): Vorbelegt {
  let out = netz;
  let geaendert = false;
  const neu = nodes.map((n) => {
    if (n.type !== "device") return n;
    const data = n.data as DeviceData;
    if (!Array.isArray(data?.ports)) return n;
    let portsNeu: Port[] | undefined;
    data.ports.forEach((port, i) => {
      const nc = port?.networkConfig;
      if (!nc || (nc.vlanKey === undefined && nc.vlan === undefined)) return;
      let key = nc.vlanKey;
      if (!key && nc.vlan !== undefined) {
        const nr = nc.vlan;
        let vlan = out.vlans.find((v) => v.nummer === nr);
        if (!vlan) {
          vlan = { key: freierSchluessel(out.vlans, `vlan${nr}`), profil: "steuerung", name: `VLAN ${nr}`, nummer: nr, quelle: "vorschlag" };
          out = { ...out, vlans: [...out.vlans, vlan] };
        }
        key = vlan.key;
      }
      const nummer = out.vlans.find((v) => v.key === key)?.nummer;
      if (key === nc.vlanKey && nummer === nc.vlan) return;
      const ncNeu = { ...nc, vlanKey: key };
      if (nummer !== undefined) ncNeu.vlan = nummer;
      else delete ncNeu.vlan;
      portsNeu ??= [...data.ports];
      portsNeu[i] = { ...port, networkConfig: ncNeu };
    });
    if (!portsNeu) return n;
    geaendert = true;
    return { ...n, data: { ...data, ports: portsNeu } } as SchematicNode;
  });
  return geaendert ? { nodes: neu, netz: out, geaendert } : { nodes, netz, geaendert: false };
}

/** Is a VLAN's IT-supplied value locked in the app (it came from the IT, change it in Odoo)? */
export function vonDerIt(vlan: NetzwerkVlan): boolean {
  return vlan.quelle === "it";
}

/** Changes a VLAN, the key stays. Fields the IT supplied stay locked unless `auchItWerte`. */
export const IT_FELDER = ["nummer", "subnetz", "gateway", "dhcp", "festeIps", "dns", "ntp"] as const;
export function vlanAendern(
  netz: NetzwerkEinstellungen,
  key: string,
  patch: Partial<Omit<NetzwerkVlan, "key">>,
  auchItWerte = false,
): NetzwerkEinstellungen {
  return {
    ...netz,
    vlans: netz.vlans.map((v) => {
      if (v.key !== key) return v;
      const p: Partial<NetzwerkVlan> = { ...patch };
      if (vonDerIt(v) && !auchItWerte) for (const f of IT_FELDER) delete p[f];
      const neu: NetzwerkVlan = { ...v, ...p, key: v.key };
      for (const k of Object.keys(neu) as (keyof NetzwerkVlan)[]) if (neu[k] === undefined || neu[k] === "") delete neu[k];
      return neu;
    }),
  };
}

// ── F: storey and room of a device ──────────────────────────────────────────

/** The storey of a schematic room: its own, else the nearest enclosing room's. */
export function raumGeschoss(nodes: readonly SchematicNode[], roomId: string | undefined): number | undefined {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let id = roomId;
  const gesehen = new Set<string>();
  while (id && !gesehen.has(id)) {
    gesehen.add(id);
    const n = byId.get(id);
    if (!n || n.type !== "room") return undefined;
    const g = (n.data as RoomData).geschoss;
    if (g !== undefined) return g;
    id = n.parentId as string | undefined;
  }
  return undefined;
}

/** Storey per device that has a floor-plan symbol on a plan with a storey (set, or read off its name). */
export function planGeschossJeGeraet(pages: readonly SchematicPage[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of pages) {
    if (p.type !== "floorplan") continue;
    const page = p as FloorplanPage;
    const g = page.geschoss ?? geschossAusName(page.label ?? "");
    if (g === undefined) continue;
    for (const s of page.symbols ?? []) if (s.deviceNodeId && !out.has(s.deviceNodeId)) out.set(s.deviceNodeId, g);
  }
  return out;
}

/**
 * Where a device is, for the network documents: storey from its floor-plan symbol, else from
 * the schematic room; the plan room (with number) when it has a symbol in a recognised room.
 */
export interface GeraeteOrt {
  geschoss?: number;
  planRaum?: string;
}

export function geraeteOrte(nodes: readonly SchematicNode[], pages: readonly SchematicPage[]): Map<string, GeraeteOrt> {
  const planG = planGeschossJeGeraet(pages);
  const planR = planRaumJeGeraet(pages);
  const out = new Map<string, GeraeteOrt>();
  for (const n of nodes) {
    if (n.type !== "device") continue;
    const ort: GeraeteOrt = {};
    const g = planG.get(n.id) ?? raumGeschoss(nodes, n.parentId as string | undefined);
    if (g !== undefined) ort.geschoss = g;
    const r = planR.get(n.id);
    if (r) ort.planRaum = r;
    out.set(n.id, ort);
  }
  return out;
}

/**
 * A port's VLAN from what someone typed into a number cell (network report, CSV): the key of
 * the VLAN with that number; a number the table lacks stays a bare number, and the next
 * table sync turns it into a new entry `vlan<Nr>`. Empty clears both.
 */
export function portVlanAusEingabe(
  nc: import("./types").PortNetworkConfig | undefined,
  netz: NetzwerkEinstellungen,
  eingabe: string | number | undefined,
): import("./types").PortNetworkConfig {
  const out = { ...nc };
  const text = eingabe === undefined ? "" : String(eingabe).trim();
  delete out.vlanKey;
  delete out.vlan;
  if (!text) return out;
  const t = text.toLowerCase();
  const n = Number(text);
  const vlan = netz.vlans.find((v) => v.key.toLowerCase() === t || v.name.toLowerCase() === t)
    ?? (Number.isInteger(n) ? netz.vlans.find((v) => v.nummer === n) : undefined);
  if (vlan) {
    out.vlanKey = vlan.key;
    if (vlan.nummer !== undefined) out.vlan = vlan.nummer;
  } else if (Number.isInteger(n)) {
    out.vlan = n;
  }
  return out;
}
