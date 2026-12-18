import type { Node, Edge } from "@xyflow/react";
import type { SerializedUnderlaySource } from "./underlaySource";
import type { CustomTypeDefs } from "./customTypes/model";

/** Connector types defined in code. Tables keyed by this stay exhaustive, so adding a
 *  built-in forces every entry; everything else uses the wide `ConnectorType`. */
export type BuiltinConnectorType =
  | "bnc" | "hd-bnc" | "hdmi" | "displayport" | "vga"
  | "xlr-3" | "xlr-4" | "xlr-5" | "trs-quarter" | "ts-quarter" | "trs-eighth" | "combo-xlr-trs"
  | "rj45" | "ethercon" | "sfp" | "lc" | "sc" | "st"
  | "usb-a" | "usb-b" | "usb-c"
  | "db7w2" | "db9" | "db15" | "db25" | "din-5" | "phoenix" | "terminal-block" | "powercon" | "edison" | "iec" | "iec-c5" | "iec-c7" | "iec-c15" | "iec-c20"
  | "schuko" | "french-power" | "europlug" | "uk-power"
  | "cee17-16a-1p-230v" | "cee17-32a-1p-230v" | "cee17-63a-1p-230v" | "cee17-125a-1p-230v" | "cee17-16a-3p-400v" | "cee17-32a-3p-400v" | "cee17-63a-3p-400v" | "cee17-125a-3p-400v"
  | "sc32" | "pa-com-8"
  | "speakon" | "socapex" | "multipin" | "rca" | "toslink" | "barrel"
  | "banana" | "binding-post" | "binding-post-banana" | "dvi" | "mini-xlr" | "opticalcon"
  | "l5-20" | "l6-20" | "l6-30" | "l21-30" | "cam-lok" | "powercon-true1"
  | "qsfp" | "qsfp28" | "qsfp-dd" | "mpo" | "digilink" | "pcie-6pin"
  | "mini-din-4" | "mini-din-7" | "mini-din-8"
  | "mini-hdmi" | "micro-hdmi" | "mini-displayport"
  | "rj11" | "rj12" | "usb-mini" | "usb-micro" | "trs-2.5mm"
  | "reverse-tnc" | "sma" | "db37"
  | "d-tap" | "v-mount" | "f-connector"
  | "lemo-2pin" | "lemo-4pin" | "lemo-5pin" | "kycon-4pin"
  | "wireless"
  | "solder-cup" | "punch-down-110" | "punch-down-66" | "krone-idc" | "d-hole-insert"
  | "none" | "other";

/** Any connector id: a built-in, or a community / user type the registry knows (or not).
 *  Look its label, cable, gender and mating up through `typeRegistry`. */
export type ConnectorType = BuiltinConnectorType | (string & {});

export interface PortNetworkConfig {
  ip?: string;
  subnetMask?: string;
  gateway?: string;
  /** Derived display only (schema v54): the number of the VLAN `vlanKey` names, set on load and
   *  whenever the drawing's VLAN table changes. Never the source of truth (SPEC-netzwerk-vlan.md). */
  vlan?: number;
  /** The VLAN this port lives in, by its fixed key in `SchematicFile.netzwerk.vlans`
   *  (e.g. "steuerung"). Ports name a VLAN by key, never by number: when the IT changes
   *  the number, one table entry changes and every port follows. */
  vlanKey?: string;
  /** VLANs (keys) this end device carries tagged on the port as well — an access point's SSIDs,
   *  a hypervisor, a remote-access PC with VLAN tagging. Makes its switch port a trunk. */
  tagged?: string[];
  dhcp?: boolean;
}

/** FACE: how a switch port is set (SPEC-netzwerk-vlan.md, C). VLANs by key, never by number. */
export interface SwitchPortConfig {
  modus: "access" | "trunk" | "aus";
  /** vlanKey: the access VLAN, or the native VLAN on a trunk. */
  untagged?: string;
  /** vlanKeys tagged on a trunk; "alle" = every VLAN. */
  tagged?: string[] | "alle";
  poe?: "auto" | "an" | "aus";
  /** Towards the core / the customer's switch. */
  uplink?: boolean;
  /** Same id = one link aggregation. */
  lag?: string;
  /** Port name on the switch; the automatic writes "Gerät · Raum". */
  beschreibung?: string;
  /** Set by hand: the automatic leaves this port alone. */
  manuell?: boolean;
}

/** FACE: a switch as a whole (SPEC-netzwerk-vlan.md, D). */
export interface SwitchGeraetConfig {
  /** A customer's switch: FACE only supplies the settings. Undefined counts as "face". */
  betreutVon?: "face" | "kunde";
  /** vlanKey. */
  managementVlan?: string;
  managementIp?: string;
  /** vlanKeys this switch is the IGMP querier for (exactly one per VLAN). */
  igmpQuerierFuer?: string[];
  /** Jumbo frames on the switch (required where JAP multicast runs through it). */
  jumbo?: boolean;
  /** JAP's own switch, configured by AMP (JAP operation "vlan"). */
  japAmp?: boolean;
  japFamilie?: "luxul" | "netgear" | "tplink" | "cisco" | "ruckus" | "andere";
}

/** FACE: one VLAN of the drawing (SPEC-netzwerk-vlan.md, A). Odoo's face_netzplan reads it. */
export interface NetzwerkVlan {
  /** Fixed and unique, e.g. "steuerung", "dante_primary". Never changes once ports point at it. */
  key: string;
  /** Profile code from Odoo: steuerung | dante_primary | dante_secondary | kamera | jap | jap_vlan | management | … */
  profil: string;
  /** Display name, e.g. "Steuerung". */
  name: string;
  /** 1–4094: the profile's suggestion, later the IT's value. */
  nummer?: number;
  /** "10.0.20.0/24" (jap_vlan: /16). */
  subnetz?: string;
  gateway?: string;
  dhcp?: "kunde" | "face" | "keins" | "statisch";
  /** Range kept free for fixed addresses, e.g. ".2–.49". */
  festeIps?: string;
  dns?: string;
  ntp?: string;
  /** Internet outbound. */
  internet?: boolean;
  /** No own VLAN: runs in the customer's existing network (not for Dante/JAP). */
  bestehendesNetz?: boolean;
  /** Where number and subnet come from. "it" locks the IT's fields in the app. */
  quelle?: "vorschlag" | "it" | "face";
  bestaetigtIt?: boolean;
}

/** FACE: a VLAN profile as Odoo's catalog knows it (face.netzplan.vlan_profiles()). */
export interface OdooVlanProfil {
  code: string;
  name: string;
  /** Suggested VLAN number. */
  nummer?: number;
  /** Example subnet; taken over only where `subnetzVorbelegen` is set. */
  subnetz?: string;
  subnetzVorbelegen?: boolean;
  /** Prefix length the IT must use: 24, 16 for JAP VLAN-switching. */
  praefix?: number;
  technik?: "generic" | "dante" | "jap" | "video_cctv" | "management";
  mtu?: "1500" | "jumbo";
  igmp?: "off" | "optional" | "required";
  /** No other devices allowed in it (JAP). */
  exklusiv?: boolean;
  /** Runs on its own switches only (JAP VLAN-switching). */
  eigeneSwitches?: boolean;
  dhcp?: NetzwerkVlan["dhcp"];
  internet?: boolean;
}

/** FACE: the drawing's network block (schema v54). Odoo reads `vlans`, the settings and `export`. */
export interface NetzwerkEinstellungen {
  vlans: NetzwerkVlan[];
  /** "vlan" = VLAN-switching on JAP's own AMP switches. Undefined counts as "multicast". */
  japBetrieb?: "multicast" | "vlan";
  routing?: "any_to_any" | "eingeschraenkt";
  routingNotiz?: string;
  /** vlanKey the Wi-Fi of the control iPads lives in natively. Undefined counts as "steuerung". */
  wlanNativIn?: string;
  /** What the automatic does with a switch port nothing is plugged into: off, or access in
   *  Steuerung as a reserve. Undefined counts as "aus". */
  freiePorts?: "aus" | "steuerung";
  /** Cache of Odoo's profile catalog (SPEC-netzwerk-vlan.md, K). */
  odooProfile?: { abgerufen: string; profile: OdooVlanProfil[] };
  /** Derived for Odoo with every save (SPEC-netzwerk-vlan.md, I); never held in the editor. */
  export?: NetzwerkExport;
}

/** FACE: one end-device network port, as Odoo's face_netzplan turns it into a port line. */
export interface NetzwerkExportPort {
  nodeId: string;
  portId: string;
  port: string;
  geraet: string;
  hersteller?: string;
  modell?: string;
  deviceType: string;
  templateId?: string;
  assetCode?: string;
  /** Room path in the schematic. */
  raum?: string;
  /** Room from the floor plan. */
  planRaum?: string;
  geschoss?: number;
  vlanKey?: string;
  tagged?: string[];
  danteNetz?: "primary" | "secondary";
  poeW: number;
  poeUnbekannt?: boolean;
  netzStatus: "fest" | "reserve";
  ip?: string;
  switchNodeId?: string;
  switchPortId?: string;
  /** Patch panels / wall plates the run passes, node ids from the device to the switch. */
  ueberPatchfeld: string[];
  notiz?: string;
}

/** FACE: one switch (or router with switch ports), as Odoo's face_netzplan makes a Verteiler of it. */
export interface NetzwerkExportSwitch {
  nodeId: string;
  name: string;
  deviceType: string;
  hersteller?: string;
  modell?: string;
  templateId?: string;
  raum?: string;
  rack?: string;
  geschoss?: number;
  poeBudgetW?: number;
  /** linkSpeed of the uplink port, e.g. "10G". */
  uplinkSpeed?: string;
  switchConfig?: SwitchGeraetConfig;
  ports: {
    portId: string;
    label: string;
    gegenstelle?: string;
    modus: SwitchPortConfig["modus"];
    untagged?: string;
    tagged?: string[] | "alle";
    poe?: SwitchPortConfig["poe"];
    uplink?: boolean;
    lag?: string;
    beschreibung?: string;
    manuell?: boolean;
    speed?: string;
  }[];
}

export interface NetzwerkExport {
  /** Save time, ISO. */
  stand?: string;
  ports: NetzwerkExportPort[];
  switches: NetzwerkExportSwitch[];
}

export interface DhcpServerConfig {
  enabled: boolean;
  rangeStart?: string;   // e.g. "192.168.1.100"
  rangeEnd?: string;     // e.g. "192.168.1.200"
  subnetMask?: string;   // e.g. "255.255.255.0"
  gateway?: string;      // e.g. "192.168.1.1"
}

export interface PortCapabilities {
  maxResolution?: string;
  maxFrameRate?: number;
  maxBitDepth?: number;
  colorSpaces?: string[];
}

export interface PortActiveConfig {
  resolution?: string;
  frameRate?: number;
  bitDepth?: number;
  colorSpace?: string;
}

/** Signal types defined in code. Tables keyed by this stay exhaustive, so adding a
 *  built-in forces every entry; everything else uses the wide `SignalType`. */
export type BuiltinSignalType =
  | "sdi"
  | "hdmi"
  | "ndi"
  | "dante"
  | "avb"
  | "analog-audio"
  | "speaker-level"
  | "bluetooth"
  | "aes"
  | "dmx"
  | "madi"
  | "usb"
  | "ethernet"
  | "fiber"
  | "displayport"
  | "hdbaset"
  | "srt"
  | "genlock"
  | "gpio"
  | "contact-closure"
  | "rs422"
  | "rs485"
  | "serial"
  | "thunderbolt"
  | "composite"
  | "s-video"
  | "vga"
  | "dvi"
  | "power"
  | "power-l1"
  | "power-l2"
  | "power-l3"
  | "power-neutral"
  | "power-ground"
  | "midi"
  | "tally"
  | "spdif"
  | "adat"
  | "ultranet"
  | "aes50"
  | "stageconnect"
  | "wordclock"
  | "aes67"
  | "ydif"
  | "rf"
  | "st2110"
  | "artnet"
  | "sacn"
  | "ir"
  | "timecode"
  | "gigaace"
  | "dx5"
  | "slink"
  | "soundgrid"
  | "fibreace"
  | "dsnake"
  | "dxlink"
  | "gps"
  | "dars"
  | "rtmp"
  | "rtsp"
  | "mpeg-ts"
  | "component-video"
  | "digilink"
  | "ebus"
  | "control-voltage"
  | "extron-exp"
  | "pots"
  | "blu-link"
  | "cresnet"
  | "dali"
  | "knx"
  | "nlight"
  | "dcp"
  | "sensor"
  // Intrusion-alarm buses. Fibra and BUS-2 are wired detector lines many devices share;
  // Jeweller is Ajax's radio link, modelled as a signal so the plan documents which hub a
  // wireless detector is enrolled on — that pairing is real cabling-equivalent information.
  | "fibra"
  | "jeweller"
  | "bus-2"
  | "com2bus"
  | "bus-1"
  | "dss2"
  | "custom";

/** Any signal id: a built-in, or a community / user type the registry knows (or not).
 *  Look its label, color, group and cable up through `typeRegistry`. */
export type SignalType = BuiltinSignalType | (string & {});

export type LineStyle = "solid" | "dashed" | "dotted" | "dash-dot";

export const LINE_STYLE_LABELS: Record<LineStyle, string> = {
  solid: "Solid",
  dashed: "Dashed",
  dotted: "Dotted",
  "dash-dot": "Dash-Dot",
};

export const LINE_STYLE_DASHARRAY: Record<LineStyle, string | undefined> = {
  solid: undefined,
  dashed: "8 4",
  dotted: "2 4",
  "dash-dot": "8 4 2 4",
};

export type PortDirection = "input" | "output" | "bidirectional" | "passthrough";

export type Gender = "male" | "female";

export interface Port {
  id: string;
  label: string;
  signalType: SignalType;
  direction: PortDirection;
  /** When true, this port's effective signal type is inherited from the connected edge at
   *  runtime (via effectiveSignalType). Used for passthrough ports where the signal is not
   *  fixed at design time. signalType is stored as "custom" as a placeholder. */
  inheritsSignal?: boolean;
  section?: string;
  connectorType?: ConnectorType;
  /** Connector gender override. Omit to derive from connector + direction convention. */
  gender?: Gender;
  /** For passthrough ports: rear-face connector type (the field-termination side). */
  rearConnectorType?: ConnectorType;
  /** For passthrough ports: rear-face gender override. */
  rearGender?: Gender;
  /** For passthrough ports: front-face connector type (the patch side). */
  frontConnectorType?: ConnectorType;
  /** For passthrough ports: front-face gender override. */
  frontGender?: Gender;
  /** ID of another passthrough port in the same device that this port is normalled to. */
  normalledTo?: string;
  /** Normalling type. Only meaningful when normalledTo is set. */
  normalling?: "full" | "half" | "none";
  capabilities?: PortCapabilities;
  networkConfig?: PortNetworkConfig;
  addressable?: boolean;
  activeConfig?: PortActiveConfig;
  isMulticable?: boolean;
  channelCount?: number;
  /** When true, this port accepts multiple connections (e.g. SRT receiver, wireless mic RX, custom logical signals). */
  multiConnect?: boolean;
  /** When true, this port attaches directly to the connected device (no separate cable needed in pack list) */
  directAttach?: boolean;
  /** When true, port renders on the opposite side of the device (input on right, output on left) */
  flipped?: boolean;
  /** Ports on the same device sharing this value are mutually exclusive — physically separate
   *  jacks on one signal path, only one usable at a time (e.g. a front-panel input that overrides
   *  the rear one). Purely advisory: connecting two of them warns, never blocks (#414). */
  exclusiveGroup?: string;
  notes?: string;
  /** PoE power draw in watts for this port (consumed when powered by switch) */
  poeDrawW?: number;
  /** FACE: the PoE draw depends on the model chosen later; Odoo turns it into the open
   *  point „PoE klären“ (SPEC-netzwerk-vlan.md, B). */
  poeUnbekannt?: boolean;
  /** FACE: which Dante network a port of a redundant Dante device serves. Set in the
   *  template; "secondary" puts the port into Dante Secondary. */
  danteNetz?: "primary" | "secondary";
  /** FACE: on a switch's port — mode, VLANs, PoE, uplink (SPEC-netzwerk-vlan.md, C). */
  switchPort?: SwitchPortConfig;
  /** USB-C Power Delivery watts this port can DELIVER (source side — charger, dock, laptop).
   *  Per-port, not a shared device budget: unlike PoE, USB-C doesn't pool power across ports. */
  usbcPowerSourceW?: number;
  /** USB-C Power Delivery watts this port CONSUMES (sink side — bus-powered device). */
  usbcPowerDrawW?: number;
  /** Link speed for network ports */
  linkSpeed?: string;
  /** Stable link back to the template port this was cloned from — used for template-sync reconciliation. */
  templatePortId?: string;
}

export interface SlotDefinition {
  id: string;
  label: string;               // "Slot 1", "VFC Slot A"
  slotFamily: string;           // e.g. "disguise-vfc", "yamaha-my"
  defaultCardId?: string;       // pre-populated when placed on canvas
  /** When true, an empty instance of this slot is hidden on the canvas node.
   *  Default false — preserves the existing "(empty)" rendering for active expansion slots.
   *  Set true on storage-media slots (SD card bays etc.) where empty rows would be visual noise. */
  hideWhenEmpty?: boolean;
  /** Set on the entries Save as Template writes for a card's sub-slot (id `parent/child`):
   *  not a chassis slot, but the card that sub-slot held when the device was saved (#422).
   *  Only user templates carry these — see slotDefinitions.ts. */
  nestedOverride?: boolean;
}

export interface InstalledSlot {
  slotId: string;
  label: string;
  slotFamily?: string;          // denormalized for UI card lookup (especially nested slots)
  parentSlotId?: string;        // links to parent slot for nested cards (e.g. SFP in a network module)
  cardTemplateId?: string;      // undefined = empty slot
  cardLabel?: string;           // denormalized for display/pack list
  cardManufacturer?: string;
  cardModelNumber?: string;
  cardUnitCost?: number;
  /** Denormalized from SlotDefinition.hideWhenEmpty so the canvas renderer doesn't have
   *  to walk the template tree on every paint. */
  hideWhenEmpty?: boolean;
  /** User toggle (per instance) to hide this slot's empty-bay row on the canvas, the way
   *  a port can be hidden. Distinct from the template-derived hideWhenEmpty. (#211) */
  hidden?: boolean;
  portIds: string[];            // tracks which ports in device.ports belong to this slot
}

/**
 * Link from a placed device to its Odoo counterpart (face.device / product.product / sale.order).
 * `assetCode` (FACE Asset-ID, e.g. "FACE-2026/00284") is the universal cross-system key. The
 * order-* fields capture provenance for devices imported from a sale order before an asset code
 * exists. See ODOO_INTEGRATION_PLAN.md.
 */
export interface OdooDeviceLink {
  assetCode?: string;
  productRef?: string;   // default_code / x_Hersteller_Nummer
  productId?: number;    // product.product id
  deviceId?: number;     // face.device id (set after write-back)
  orderRef?: string;     // sale.order name (provenance)
  orderLineId?: number;  // sale.order.line id
  unitIndex?: number;    // unit number within an order line's quantity
}

/**
 * Electrical protection class (IEC 61140), as used by the Geräteprüfung in Odoo:
 * I = earthed (PE), II = double insulated, III = SELV. Undefined means nobody has
 * stated one — which is a valid and common answer for passive gear.
 */
export type ProtectionClass = "1" | "2" | "3";

export interface DeviceData {
  [key: string]: unknown;
  label: string;
  /** Short alternative name (e.g. "HDC-5500" instead of "Sony HDC-5500 Studio Camera").
   *  Initialized from template.shortName at placement; editable per-instance. */
  shortName?: string;
  /** Per-instance override for using shortName on this device.
   *  undefined = inherit SchematicFile.useShortNames (which itself defaults false). */
  useShortName?: boolean;
  /** Per-instance override for wrapping the device label across multiple lines.
   *  undefined = inherit SchematicFile.wrapDeviceLabels. */
  wrapLabel?: boolean;
  hostname?: string;
  deviceType: string;
  ports: Port[];
  /** Device exists in the project (BOQ, pack list, racks, patch view) but is not rendered
   *  on the schematic canvas and is excluded from routing/overlap. v1: patch panels only,
   *  created from the Patch Panels page. Paired with node.hidden = true (React Flow). */
  offCanvas?: boolean;
  color?: string;
  /** Custom header background color (#9) */
  headerColor?: string;
  /** KNX physical (individual) address for documentation/commissioning, e.g. "1.1.5". */
  knxAddress?: string;
  /** DALI short address (0–63) or address range for documentation/commissioning. */
  daliAddress?: string;
  /** Address on an intrusion-alarm bus, for documentation and commissioning: a Telenot
   *  BUS-2 detector address, an Ajax Fibra line + device slot. Free text, because each
   *  system numbers its own way and the plan has to carry what the installer typed. */
  busAddress?: string;
  /** Link to the Odoo counterpart (FACE Asset-ID, product, sale-order provenance). */
  odoo?: OdooDeviceLink;
  /** Original template label — present while device participates in auto-numbering.
   *  Cleared when the user gives the device a custom name. */
  baseLabel?: string;
  /** Permanent template identity — what the device *is* (e.g. "BMD SDI→HDMI").
   *  Never cleared on rename. Used for pack list grouping. */
  model?: string;
  templateId?: string;
  templateVersion?: number;
  manufacturer?: string;
  modelNumber?: string;
  /** Manufacturer spec sheet / product page URL — inherited from the source template but editable per-device */
  referenceUrl?: string;
  /** Fixed installation cable spec, inherited from the template (see DeviceTemplate.installCable). */
  installCable?: string;
  /** Standing installation note, inherited from the template (see DeviceTemplate.installNotes). */
  installNotes?: string;
  /** Floorplan symbol, inherited from the template (see DeviceTemplate.planSymbol). */
  planSymbol?: PlanSymbolSpec;
  /** Electrical load data of a loudspeaker, inherited from the template (see DeviceTemplate.speakerLoad). */
  speakerLoad?: SpeakerLoadSpec;
  /** This one device's own acoustic data. Normally unset: the data is looked up through the
   *  template and the maker's data files when a level map needs it, not copied onto every
   *  device (see DeviceTemplate.speakerAcoustics). */
  speakerAcoustics?: SpeakerAcousticSpec;
  /** Output capability of an amplifier, inherited from the template (see DeviceTemplate.ampLoad). */
  ampLoad?: AmplifierLoadSpec;
  /** How each speaker output of this amplifier is run, by port id. It is the amplifier's
   *  setting — one switch on the device — so it lives here and every plan reads it. */
  ampChannels?: Record<string, AmpChannelSetting>;
  /** FACE: DIN-rail terminal layout, from the template (Verteilerplan). */
  verteiler?: VerteilerGeraetSpec;
  /** Device category (e.g. "video", "audio") — meaningful for custom templates and community submissions */
  category?: string;
  showAllPorts?: boolean;
  hiddenPorts?: string[];
  /** Per-device "show only connected ports" toggle (#135). When true, ports with no
   *  active connection are hidden from this device's canvas rendering (stubbed
   *  connections count as connected). Independent of — and OR-combined with — the
   *  global SchematicFile.hideUnconnectedPorts view setting. Display-only: reports and
   *  routing are unaffected. */
  showOnlyConnectedPorts?: boolean;
  /** Size the canvas box to fit its port labels instead of the standard 144 px (#418).
   *  A live mode, not a stored width: the device re-fits whenever its labels change.
   *  Stamped on every newly placed device; devices from files saved before it existed
   *  stay standard width until the user opts in (device menu > Fit Width to Labels). */
  fitWidth?: boolean;
  dhcpServer?: DhcpServerConfig;
  isCableAccessory?: boolean;
  integratedWithCable?: boolean;
  slots?: InstalledSlot[];
  powerDrawW?: number;
  /** Total supply/output capacity in watts — power distribution, company switches, power supplies */
  powerCapacityW?: number;
  voltage?: string;
  /** Electrical protection class per IEC 61140. Deliberately left undefined where
   *  it does not apply (passive speakers, patch panels, adapters): the value ends up
   *  on a safety test record in Odoo, so "not stated" must stay distinguishable from
   *  a real class. Never derived from the device type — a guessed class on a test
   *  protocol is worse than an empty field. */
  protectionClass?: ProtectionClass;
  /** Thermal load in BTU/h for HVAC sizing; auto-derived from powerDrawW × 3.412 if omitted */
  thermalBtuh?: number;
  /** PoE budget in watts (for network switches — power this device *supplies* over PoE) */
  poeBudgetW?: number;
  /** PoE draw in watts (power this device *consumes* over PoE, e.g. a camera or AP) */
  poeDrawW?: number;
  /** Unit cost in dollars (optional, for BOM/quoting) */
  unitCost?: number;
  /** Per-instance serial number, carried into the pack list / device report (#P2-025) */
  serialNumber?: string;
  /** Free-text device-level note, carried into the pack list / device report (#P2-032) */
  note?: string;
  /** Marks this device as a (cold) spare — flagged in reports, not part of the active signal path (#P2-014) */
  isSpare?: boolean;
  /** FACE: fixed in the plan, or a reserve whose model is still open (e.g. a video bar
   *  „je nach Modell“). Odoo lists reserve devices apart. Undefined counts as "fest". */
  netzStatus?: "fest" | "reserve";
  /** FACE: switch-wide settings (SPEC-netzwerk-vlan.md, D). */
  switchConfig?: SwitchGeraetConfig;
  /** Where this device is coming from — own stock, being procured, or another contractor (#P2-028) */
  procurementSource?: "stock" | "procuring" | "contractor";
  isVenueProvided?: boolean;
  /** Physical height in millimeters — reserved for future rack management */
  heightMm?: number;
  /** Physical width in millimeters — reserved for future rack management */
  widthMm?: number;
  /** Physical depth in millimeters — reserved for future rack management */
  depthMm?: number;
  /** Device weight in kilograms — reserved for future rack management */
  weightKg?: number;
  /** Optional rack-form override — when set, bypasses the size heuristic in `inferRackForm`.
   *  Use for edge cases (e.g., desktop unit with optional rack ears, oddly-sized half-rack gear). */
  rackForm?: "full" | "half" | "shelf-only";
  /** Adapter visibility override — only meaningful for deviceType "adapter" */
  adapterVisibility?: "default" | "force-show" | "force-hide";
  /** User-customizable auxiliary data rows. Each row carries its own slot (header vs
   *  footer) and text; blank text entries within a slot render as separator gaps. */
  auxiliaryData?: AuxRow[];
  /** Search terms used to find this device in the library; editable per-placement so
   *  improved terms can ride the "save as template" submission flow. */
  searchTerms?: string[];
  /** Custom face-plate connector layout (overrides auto-layout) */
  facePlateLayout?: FacePlateLayout;
}

/** One row of auxiliary data shown on a device node. */
export interface AuxRow {
  /** Display text — may contain `{{token}}` placeholders (e.g. `{{modelNumber}}`). */
  text: string;
  /** Whether the row renders above the ports (header) or below them (footer).
   *  Defaults to "footer" when omitted. */
  position?: "header" | "footer";
}

export interface FacePlateLayout {
  positions: Record<string, { x: number; y: number }>;
  labels?: FacePlateLabel[];
  /** Custom device label position and size (defaults to top-center) */
  deviceLabel?: { x: number; y: number; fontSize?: number };
}

export interface FacePlateLabel {
  id: string;
  text: string;
  x: number; // 0-100 percentage
  y: number; // 0-100 percentage
}

export type DeviceNode = Node<DeviceData, "device">;

export interface RoomData {
  [key: string]: unknown;
  label: string;
  /** FACE: room kept free around the content for lines, px (arrange_room/fit_room margin). */
  layoutMargin?: number;
  color?: string;
  borderColor?: string;
  borderStyle?: "dashed" | "solid" | "dotted";
  labelSize?: number;
  locked?: boolean;
  isEquipmentRack?: boolean;
  linkedRackPageId?: string;
  linkedRackId?: string;
  /** Place among the rooms where boxes overlap, higher in front (roomStacking.ts). Missing:
   *  by the room's place in the node list, as before anyone restacked. */
  stackOrder?: number;
  /** FACE: storey of the room, 0 = ground floor, −1 = basement, 1 = first floor. Rooms
   *  nested inside inherit it (SPEC-netzwerk-vlan.md, F). */
  geschoss?: number;
}

export type RoomNode = Node<RoomData, "room">;

export interface NoteData {
  [key: string]: unknown;
  /** HTML content from contentEditable */
  html: string;
  /** Background color for the note card (#P3-013). Defaults to the standard yellow note style. */
  color?: string;
}

export type NoteNode = Node<NoteData, "note">;

export interface AnnotationData {
  [key: string]: unknown;
  /** Shape type for the annotation (#24) */
  shape: "rectangle" | "ellipse" | "circle" | "diamond" | "triangle";
  /** Fill color */
  color?: string;
  /** Border color */
  borderColor?: string;
  /** Optional text label */
  label?: string;
  /** Font size for the label in px */
  fontSize?: number;
}

export type AnnotationNode = Node<AnnotationData, "annotation">;

export interface StubLabelData {
  [key: string]: unknown;
  /** Signal type — controls border color, matches the linked connection */
  signalType: SignalType;
  /** Shared with the partner stub node + both stub-leg edges. Identifies one logical cable. */
  linkedConnectionId: string;
  /** Which end of the logical connection this stub represents */
  side: "source" | "target";
  /** When true, prefix the label text with the direction arrow (per-stub override; falls back to global setting) */
  showArrow?: boolean;
  /** When true, append [PortName] to the label text (per-stub override; falls back to global setting) */
  showPort?: boolean;
  /** When true, append (RoomName) to the label text (per-stub override; falls back to global setting) */
  showRoom?: boolean;
  /** When/whether to append page number (per-stub override; falls back to global setting) */
  pageMode?: StubLabelPageMode;
  /** What this tag prints — the full destination description, or the cable ID alone.
   *  Undefined = "full", so every schematic saved before #270 reads back unchanged. */
  labelMode?: StubLabelMode;
  /** True once one-shot auto-placement has aligned this stub with its port. Skips the
   *  align-Y / clear-overlap pass on every subsequent mount so user-dragged positions
   *  survive page refresh. New stubs from convertEdgeToStubs get auto-placed once and
   *  flipped to true; legacy stubs are flipped true wholesale by the v33→v34 migration. */
  placed?: boolean;
  /** True once the user has dragged this stub to a custom position. Such stubs are NOT
   *  auto-re-placed when their device moves (the user's placement wins); cleared by
   *  "Reset Route" so the stub re-anchors to its port. (#182) */
  userMoved?: boolean;
}

export type StubLabelNode = Node<StubLabelData, "stub-label">;

/** A free-text "stub" attached to a SINGLE device port (#196). Unlike a stub-label,
 *  it is NOT backed by any real connection — there is no edge and no linkedConnectionId,
 *  so it never appears in cable/pack/network reports and does not count a port as
 *  "connected". Used to note things like "Client LAN" on a port without drawing a device
 *  for the far end. The node draws its own short leader line to the anchor port. */
export interface TextStubData {
  [key: string]: unknown;
  /** Free text the user types (e.g. "Client LAN"). */
  text: string;
  /** Signal type of the anchored port — drives the border/leader colour only. */
  signalType: SignalType;
  /** The device this text stub is attached to. */
  anchorNodeId: string;
  /** The base port id (not the -in/-out/-rear/-front handle) this stub annotates. */
  anchorPortId: string;
  /** Which side of the label box faces the device ("l" = device is to the left of the
   *  box, "r" = device is to the right). Mirrors defaultStubPlacement's handle. */
  side: "l" | "r";
  /** True once one-shot auto-placement has aligned the box with its port (see StubLabelData.placed). */
  placed?: boolean;
  /** True once the user has dragged the box; suppresses auto-re-placement on device moves. */
  userMoved?: boolean;
}

export type TextStubNode = Node<TextStubData, "text-stub">;

export interface WaypointData {
  [key: string]: unknown;
  /** The connection edge this waypoint belongs to. */
  edgeId: string;
  /** Position within the edge's manualWaypoints array. */
  index: number;
}

export type WaypointNode = Node<WaypointData, "waypoint">;

/** A bundle's break-in / break-out junction. POSITION ANCHOR only — no edges attach to it.
 *  Each bundle owns exactly two (role "in" = where members gather into the trunk, role "out"
 *  = where they fan back out). The router reads these positions as the comb's entry/exit
 *  (in place of the auto-computed computeBundleTrunk). Members stay single source→target
 *  connections, so the per-cable / schedule-row count is unaffected. */
export interface BundleJunctionData {
  [key: string]: unknown;
  /** The bundle this junction anchors. Matches each member connection's data.bundleId
   *  and the BundleMeta.id key. */
  bundleId: string;
  /** Which end of the trunk this anchor controls. */
  role: "in" | "out";
  /** True once the user has dragged it. Until then the heal pass may reposition it from
   *  member device geometry (sticky-after-drag, mirroring StubLabelData.placed). */
  placed?: boolean;
}

export type BundleJunctionNode = Node<BundleJunctionData, "bundle-junction">;

export type SchematicNode = DeviceNode | RoomNode | NoteNode | AnnotationNode | StubLabelNode | TextStubNode | WaypointNode | BundleJunctionNode;

/** One intermediate patch-panel hop on a connection's physical path (source → target order).
 *  The panel is a real device node (deviceType "patch-panel"), possibly off-canvas. */
export interface PatchHop {
  panelNodeId: string;
  /** Passthrough port id on that panel. */
  portId: string;
}

/** Per-segment user overrides for a patched connection. Index i = physical segment i
 *  (0 = source-side). Cleared wholesale whenever patchHops change (indices would shift). */
export interface PatchSegmentOverride {
  label?: string;
  cableLength?: string;
}

export interface ConnectionData {
  [key: string]: unknown;
  signalType: SignalType;
  manualWaypoints?: { x: number; y: number }[];
  /** When true, manualWaypoints were auto-generated from A* route and can be overwritten on re-route */
  autoRouteWaypoints?: boolean;
  connectorMismatch?: boolean;
  cableId?: string;
  cableLength?: string;
  multicableLabel?: string;
  /** User-defined label displayed on the connection line (#5) */
  label?: string;
  /** Per-end label at the source side. Overrides `label` at the source endpoint. (#114) */
  sourceLabel?: string;
  /** Per-end label at the target side. Overrides `label` at the target endpoint. (#114) */
  targetLabel?: string;
  /** When set, this edge is one half of a logical cable that has been split into two
   *  stub-leg edges connected via stub-label nodes. Both halves share the same id. */
  linkedConnectionId?: string;
  /** Bundle membership — connections sharing a bundleId route along one shared physical
   *  trunk (a snake/multicore) that gathers at one end and fans out at the other. Each
   *  member stays its own cable in the schedule. */
  bundleId?: string;
  /** @deprecated v31+: stubs are real nodes now. Kept on the type so the v30→v31 migration can read it. */
  stubbed?: boolean;
  /** @deprecated v31+: replaced by StubLabelNode position. */
  stubSourceEnd?: { x: number; y: number };
  /** @deprecated v31+: replaced by StubLabelNode position. */
  stubTargetEnd?: { x: number; y: number };
  /** @deprecated v31+: migrated to the source-leg edge's manualWaypoints. */
  stubSourceWaypoints?: { x: number; y: number }[];
  /** @deprecated v31+: migrated to the target-leg edge's manualWaypoints. */
  stubTargetWaypoints?: { x: number; y: number }[];
  /** Allow connection between incompatible connector types (#6) */
  allowIncompatible?: boolean;
  /** @deprecated Use hideCableId instead. Migrated in schema v25. */
  hideLabel?: boolean;
  /** Per-edge: hide cable ID label (#61) */
  hideCableId?: boolean;
  /** Per-edge: cable ID endpoint spacing override in pixels (#61) */
  cableIdGap?: number;
  /** Per-edge: cable ID midpoint offset along path in pixels (#61) */
  cableIdMidOffset?: number;
  /** Per-edge: cable ID label display mode override (#61) */
  cableIdLabelMode?: "endpoint" | "midpoint";
  /** @deprecated v31+: moved to StubLabelData.showPort. */
  stubLabelShowPort?: boolean;
  /** @deprecated v31+: moved to StubLabelData.pageMode. */
  stubLabelPageMode?: StubLabelPageMode;
  /** Edge represents a direct physical attachment, not a separate cable */
  directAttach?: boolean;
  /** Visual line style — solid (default), dashed, dotted, or dash-dot */
  lineStyle?: LineStyle;
  /** Per-connection drawn line width in px, 1–8 (#415). Absent = the default 2px. Purely
   *  visual — routing never reads it. Ignored for direct-attach. See src/lineWidth.ts. */
  strokeWidth?: number;
  /** Per-connection color override (CSS color). Falls back to signal-type color. Ignored for direct-attach. */
  color?: string;
  /** User-dragged cable-ID label position, stored as an offset (in flow units) relative to the
   *  routed path midpoint. The midpoint is recomputed on every re-route, so the label follows the
   *  cable when it moves while keeping the user's displacement. Cleared to revert to auto-placement. */
  labelOffset?: { x: number; y: number };
  /** Whether this cable is a patch lead or part of the fixed field / infrastructure install (#P2-019) */
  cableUse?: "patch" | "field";
  /** Conductor gauge in AWG — free text to allow values like "12", "18", "2/0" (#P2-015) */
  gaugeAwg?: string;
  /** Alternate / contractor name for this cable, shown alongside the internal cable ID (#P2-023) */
  cableAlias?: string;
  /** Marks the cable as tested / certified (#P2-031) */
  tested?: boolean;
  /** ISO date (YYYY-MM-DD) the cable was tested / certified (#P2-031) */
  testedDate?: string;
  /** Intermediate patch-panel hops (source → target). Presence (length > 0) marks the
   *  connection as "patched": schedules expand it into hops.length+1 physical cables
   *  with suffix IDs (E001 → E001-A/-B/…). The canvas edge itself is untouched. */
  patchHops?: PatchHop[];
  /** Sparse per-segment overrides, parallel to the segment list (patchHops.length + 1). */
  patchSegments?: PatchSegmentOverride[];
}

export type ConnectionEdge = Edge<ConnectionData>;

/** FACE: a DIN-rail device as the Verteilerplan draws it (SPEC-verteilerplan.md, „REG-Geräte“):
 *  its width in TE and its terminals where the device has them, from the datasheet. A KNX
 *  actuator's channels switch between a channel input and output terminal. */
export type VerteilerKlemmenFunktion = "L" | "N" | "PE" | "kanal-ein" | "kanal-aus" | "bus+" | "bus-" | "eingang" | "sonstiges";

export interface VerteilerGeraetKlemme {
  /** As printed on the device: "1", "L", "Bus+", "A1". */
  name: string;
  seite: "oben" | "unten";
  /** Place from the left, 1-based, as on the device. */
  pos: number;
  funktion: VerteilerKlemmenFunktion;
  /** The channel a channel terminal belongs to: "A", "1". */
  kanal?: string;
  /** Where the terminal is on the front view (`ansicht`), mm from its left edge. */
  x?: number;
}

export interface GeraeteAnsichtText {
  x: number;
  y: number;
  /** Text height in mm. */
  s: number;
  t: string;
  a?: "start" | "middle" | "end";
  /** Degrees, clockwise on the sheet. */
  r?: number;
  /** A terminal name. */
  klemme?: boolean;
}

/** A device's front view from the manufacturer's CAD file (verteiler/dxfAnsicht.ts): mm,
 *  y down, origin top-left. The Verteilerplan draws the device as this picture. */
export interface GeraeteAnsicht {
  w: number;
  h: number;
  /** Polylines, flat [x0, y0, x1, y1, …]. */
  linien: number[][];
  /** Filled closed areas, flat as above. */
  flaechen: number[][];
  texte: GeraeteAnsichtText[];
}

export interface VerteilerGeraetSpec {
  teBreite: number;
  klemmen: VerteilerGeraetKlemme[];
  /** The front view; without one the plan draws a plain box with the terminal names. */
  ansicht?: GeraeteAnsicht;
  kanaele?: { nr: string; art: "schliesser" | "wechsler" | "dimmer" | "jalousie" | "eingang" }[];
}

/** FACE: what a terminal block or one of its accessories is on the rail (SPEC-verteiler-aufbau.md).
 *  The Aufbauplan takes widths from here and the Stückliste counts by it. */
export const REIHENKLEMMEN_ARTEN = ["klemme", "einspeisung", "abschlussplatte", "halteplatte", "endwinkel", "querbruecke", "sammelschiene", "markierer"] as const;
export type ReihenklemmeArt = (typeof REIHENKLEMMEN_ARTEN)[number];
/** One level of a multi-level terminal. NT is N connected to the busbar over a disconnect slide. */
export const KLEMMEN_ETAGEN = ["L", "N", "NT", "PE"] as const;
export type KlemmenEtage = (typeof KLEMMEN_ETAGEN)[number];
/** Parts that sit on the rail and need a width. */
export const REIHENKLEMMEN_AUF_SCHIENE: readonly ReihenklemmeArt[] = ["klemme", "einspeisung", "abschlussplatte", "halteplatte", "endwinkel"];

export interface ReihenklemmeSpec {
  art: ReihenklemmeArt;
  /** Systems the part belongs to or fits, e.g. ["AITB 2.5 BB"]. Accessories are found by it. */
  serien: string[];
  /** Width on the rail in mm, off the datasheet. Missing means not known yet; `klaerung` says why. */
  breiteMm?: number;
  /** Levels in the order of the type designation: N-L-PE is ["N", "L", "PE"]. */
  etagen?: KlemmenEtage[];
  querschnittMm2?: number;
  /** Has the shaft for the N busbar (BB), or feeds it. */
  sammelschiene?: boolean;
  /** Cross-connector: number of poles and pitch. Marker: pitch. */
  pole?: number;
  rasterMm?: number;
  /** Busbar: length of one piece. */
  laengeMm?: number;
  /** The maker's order number, for the Stückliste (Weidmüller: 2668950000). */
  bestellNr?: string;
  /** Pieces per pack. */
  vpe?: number;
  /** What is still open about the data, e.g. sources that disagree. */
  klaerung?: string;
  /** The part as seen from the front of the panel, off the maker's CAD file (Weidmüller's
   *  "front" view: width along the rail × length across it). The Aufbauplan draws it. */
  ansicht?: GeraeteAnsicht;
  /** Where the DIN rail's middle lies on `ansicht`: mm from its top edge. Read off the foot in
   *  the maker's side view; without it the Aufbauplan centres the part on the rail. */
  schieneMm?: number;
}

export interface DeviceTemplate {
  id?: string;
  version?: number;
  deviceType: string;
  category?: string;
  label: string;
  /** Optional short name (e.g. model number without manufacturer prefix). When the
   *  schematic's "use short names" setting is on, this is shown instead of label. */
  shortName?: string;
  hostname?: string;
  ports: Port[];
  color?: string;
  /** Header bar color saved with the template. A device placed from this template takes it
   *  ahead of the project override and the app preference (#354). Absent means "no opinion",
   *  so the default settings decide as before. */
  headerColor?: string;
  searchTerms?: string[];
  manufacturer?: string;
  modelNumber?: string;
  imageUrl?: string;
  referenceUrl?: string;
  /** Fixed installation cable for this model, as it should read on a plan legend —
   *  e.g. "Kabel aus Decke: 2x2,5 mm²" or "Ausschnitt: 170 mm". Copied onto placed
   *  devices and pulled into the floorplan legend row of any group bound to the model. */
  installCable?: string;
  /** Standing installation note for this model ("Montage an der Decke; Kabeldurchführung
   *  5 cm von der Wand"). Floorplan legends list it under their installation notes. */
  installNotes?: string;
  /** How this model is drawn on a floorplan: shape, color and an optional glyph inside the
   *  symbol. A group created for the model inherits it, so the same speaker looks the same
   *  on every plan. Without one, the shape follows the device type and the color the id. */
  planSymbol?: PlanSymbolSpec;
  /** What the loudspeaker asks of an amplifier channel: nominal impedance, continuous
   *  power, transformer taps and spectral profile. Feeds the line load calculation on
   *  loudspeaker plans (see src/speakerLoad.ts). */
  speakerLoad?: SpeakerLoadSpec;
  /** Sensitivity and directivity, imported from the EASE GLL Viewer's tables or entered off
   *  the datasheet. Feeds the level map on loudspeaker plans (src/speakerSpl.ts). Models of
   *  the makers we keep data files for need nothing here — see src/speakerAcousticsData.ts. */
  speakerAcoustics?: SpeakerAcousticSpec;
  /** What the amplifier can deliver per channel and in total. Same purpose. */
  ampLoad?: AmplifierLoadSpec;
  /** What an access point radiates, per band. Feeds the Wi-Fi heatmap on floorplans. */
  wifi?: WifiRadioSpec;
  /** What a ceiling array microphone covers. A coverage area on a floorplan starts from it. */
  micCoverage?: MicCoverageSpec;
  /** What a detector reaches, off its datasheet. A coverage area on a floorplan starts from it. */
  detection?: DetectionSpec;
  /** A camera's fixed lens, off its datasheet. Its coverage area takes angle and sensor from
   *  it, and neither can be changed on the plan. A camera with zoom carries none. */
  cameraLens?: CameraLensSpec;
  /** FACE: as a DIN-rail device in the Verteilerplan — TE width and terminal layout. */
  verteiler?: VerteilerGeraetSpec;
  /** FACE: as a terminal block or accessory in the Aufbauplan — width, levels, series. */
  klemme?: ReihenklemmeSpec;
  slots?: SlotDefinition[];
  slotFamily?: string;           // only set on expansion card templates
  powerDrawW?: number;           // Max power consumption in watts
  powerCapacityW?: number;       // Total supply/output capacity in watts (power distribution, company switches, power supplies)
  voltage?: string;              // Informational: "100-240V", "208V", "120V"
  protectionClass?: ProtectionClass; // IEC 61140 class; preset per template so it isn't typed per device
  thermalBtuh?: number;          // Thermal load in BTU/h for HVAC sizing; auto-derived from powerDrawW × 3.412 if omitted
  isVenueProvided?: boolean;     // Venue-owned gear — excluded from pack list
  poeBudgetW?: number;           // PoE budget in watts (switches/PSEs supplying PoE)
  poeDrawW?: number;             // PoE draw in watts (PDs consuming PoE — cameras, APs, etc.)
  unitCost?: number;             // MSRP / default unit cost in dollars
  heightMm?: number;             // Physical height in millimeters
  widthMm?: number;              // Physical width in millimeters
  depthMm?: number;              // Physical depth in millimeters
  weightKg?: number;             // Device weight in kilograms
  rackForm?: "full" | "half" | "shelf-only"; // Optional override for the size-based rack-form heuristic
  auxiliaryData?: AuxRow[];      // Aux rows shown on the node (each row carries its own header/footer slot)
  facePlateLayout?: FacePlateLayout; // Custom face-plate connector positions
}

export interface CustomTemplateGroup {
  id: string;
  label: string;
  collapsed?: boolean;
}

export interface CustomTemplateMeta {
  groups: CustomTemplateGroup[];
  order: string[];                          // template key (id ?? deviceType) in display order
  groupAssignments: Record<string, string>; // template key -> groupId
}

export interface TemplatePreset {
  ports: Port[];
  hiddenPorts?: string[];
  color?: string;
  /** Header bar color saved with the preset — the most specific saved color there is, so it
   *  outranks the template's own and both default settings (#354). */
  headerColor?: string;
}

export interface OwnedGearItem {
  template: DeviceTemplate;
  quantity: number;
}

export interface OwnedGearFile {
  version: 1;
  ownedGear: OwnedGearItem[];
}

export interface CustomField {
  id: string;
  label: string;
  value: string;
}

export interface TitleBlock {
  showName: string;
  venue: string;
  designer: string;
  engineer: string;
  date: string;
  drawingTitle: string;
  company: string;
  revision: string;
  logo: string;
  customFields: CustomField[];
}

export type CellContentType = "field" | "static" | "logo" | "pageNumber";

export interface TitleBlockCell {
  id: string;
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  content:
    | { type: "field"; field: string }
    | { type: "static"; text: string }
    | { type: "logo" }
    | { type: "pageNumber" };
  fontSize: number;
  fontWeight: "normal" | "bold";
  fontFamily: "sans-serif" | "serif" | "monospace";
  align: "left" | "center" | "right";
  color: string;
}

export interface TitleBlockLayout {
  columns: number[];
  rows: number[];
  cells: TitleBlockCell[];
  widthIn: number;
  heightIn: number;
}

// ── Rack Builder Types ──────────────────────────────────────────────

export type RackType = "floor-19" | "wall-mount" | "desktop" | "open-2post" | "open-4post";

export const RACK_TYPE_LABELS: Record<RackType, string> = {
  "floor-19": "19\" Floor Standing",
  "wall-mount": "Wall Mount",
  "desktop": "Desktop / Tabletop",
  "open-2post": "Open Frame (2-Post)",
  "open-4post": "Open Frame (4-Post)",
};

export interface RackData {
  id: string;
  label: string;
  rackType: RackType;
  /** Rack height in rack units (e.g. 42, 25, 12) */
  heightU: number;
  /** Rack depth in mm (600, 800, 1000, 1200) */
  depthMm: number;
  /** Width class — 19" standard or half-rack */
  widthClass: "19in" | "half";
  /** Position on the rack page canvas */
  position: { x: number; y: number };
  linkedRoomId?: string;
  /** Unit cost of the rack enclosure itself, so it appears as a purchasable line item (#P2-024) */
  unitCost?: number;
}

export interface RackDevicePlacement {
  id: string;
  rackId: string;
  /** Links to the device's node ID in the schematic */
  deviceNodeId: string;
  /** Bottom U position (1-based, bottom-up numbering) */
  uPosition: number;
  /** Which face of the rack the device is mounted on */
  face: "front" | "rear";
  /** For half-rack-width devices mounted in a 19" rack */
  halfRackSide?: "left" | "right";
  /** When set, this device sits on the shelf accessory with that ID; uPosition/face are
   *  inherited from the shelf and `halfRackSide` is ignored. */
  mountedOnShelfId?: string;
  /** Only meaningful when mountedOnShelfId is set: device is laid on its side
   *  (90° rotation around the depth axis). Width and height swap when rendered. */
  rotated?: boolean;
  /** Only meaningful when mountedOnShelfId is set: free-form position on the shelf,
   *  in mm. `x` is offset from the shelf's left inner-rail; `y` is height above the
   *  shelf surface (for stacking). Default {x:0, y:0} when undefined. */
  shelfOffsetMm?: { x: number; y: number };
}

/** A front + rear pair whose summed depth exceeds the rack's internal depth at overlapping U positions. */
export interface RackDepthConflict {
  aId: string;
  bId: string;
  uOverlapStart: number;
  uOverlapEnd: number;
  depthOverhangMm: number;
}

export type RackAccessoryType = "blank-panel" | "vent-panel" | "shelf" | "drawer" | "cable-manager" | "brush-strip" | "fan-unit";

export const RACK_ACCESSORY_LABELS: Record<RackAccessoryType, string> = {
  "blank-panel": "Blank Panel",
  "vent-panel": "Vent Panel",
  "shelf": "Shelf",
  "drawer": "Drawer",
  "cable-manager": "Cable Manager",
  "brush-strip": "Bürstenleiste",
  "fan-unit": "Fan Unit",
};

export interface RackAccessory {
  id: string;
  rackId: string;
  type: RackAccessoryType;
  uPosition: number;
  heightU: number;
  face: "front" | "rear";
  label?: string;
  /** Usable depth for shelf-mounted gear in mm (only meaningful when type === "shelf").
   *  Defaults to ~60% of rack.depthMm when unset. */
  shelfDepthMm?: number;
  /** Set when the MCP bridge auto-created this shelf to hold a shelf-only device; its value
   *  is the id of that original placement. Its PRESENCE marks the shelf as bridge-created AND
   *  not-yet-touched-by-the-user — `remove_device_from_rack` will auto-remove the shelf only
   *  when unracking that exact placement while it is the shelf's sole occupant. Any user edit
   *  (rename/resize/depth/move via `updateRackAccessory`, adding a second device via
   *  `addShelfMountedDevice`, or page duplication) clears this field, so an adopted shelf is
   *  never auto-removed. */
  bridgeCreatedForPlacementId?: string;
}

export interface RackElevationPage {
  id: string;
  label: string;
  type: "rack-elevation";
  racks: RackData[];
  placements: RackDevicePlacement[];
  accessories: RackAccessory[];
}

export interface PrintViewport {
  id: string;
  kind: "rack-front" | "rack-rear" | "rack-side";
  rackRefPageId: string;
  rackRefId: string;
  positionMm: { x: number; y: number };
  sizeMm: { w: number; h: number };
  scale?: number;
  showLabel?: boolean;
  showStats?: boolean;
}

export interface PrintSheetPage {
  id: string;
  label: string;
  type: "print-sheet";
  paperId: string;
  orientation: "landscape" | "portrait";
  customWidthIn?: number;
  customHeightIn?: number;
  viewports: PrintViewport[];
  showTitleBlock: boolean;
}

/** The Patch Panels view page — a single project-wide patch bay tab that renders every
 *  patch-panel device (canvas or off-canvas) with its port occupancy. Pure view state;
 *  panels and patch assignments live on nodes/edges, so deleting the page loses nothing. */
export interface PatchPanelViewPage {
  id: string;
  label: string;
  type: "patch-panel";
}

/** Shape a floorplan symbol is drawn with. Circles match the reference plans
 *  (loudspeakers); the others exist so several device families stay distinguishable
 *  on a monochrome print. */
// ── Loudspeaker load model ───────────────────────────────────────────
// Modeled on the Bose PowerShareX Design Tool: a channel's requested burst power is
// twice the speakers' continuous rating (Lo-Z) or the sum of their taps (70 V / 100 V),
// the spectral profile sets the crest factor that turns burst into average power, and
// the amplifier is checked against peak voltage, peak current, per-channel and pooled
// power. Brand-neutral — the same numbers describe Audac, JBL, Voice-Acoustic or Tennax.

/** Spectral profile of what the speaker reproduces: full range, low / mid / high band of a
 *  multi-amped box, or subwoofer. Governs the crest factor (average vs burst power). */
export type SpeakerLoadProfile = "FR" | "LF" | "MF" | "HF" | "SW";
export const SPEAKER_LOAD_PROFILES: SpeakerLoadProfile[] = ["FR", "LF", "MF", "HF", "SW"];

export interface SpeakerLoadSpec {
  /** Nominal impedance in ohms for low-impedance (direct) operation. */
  impedanceOhm?: number;
  /** Continuous (RMS / pink noise) power handling in watts, from the datasheet. */
  rmsPowerW?: number;
  /** Transformer tap settings available in watts, highest first — e.g. [80, 40, 20, 10, 5].
   *  Empty or undefined = the model has no 70 V / 100 V transformer. */
  tapsW?: number[];
  /** Default "FR". */
  profile?: SpeakerLoadProfile;
}

/** Octave bands a loudspeaker's acoustic data is kept in, in Hz. */
export const SPEAKER_BANDS_HZ = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export type SpeakerBandHz = (typeof SPEAKER_BANDS_HZ)[number];

/**
 * How loud a loudspeaker is and where it sends the sound — what the level map on a
 * loudspeaker plan is computed from (src/speakerSpl.ts, SPEC-lautsprecher-pegel.md).
 *
 * The figures come out of the manufacturer's GLL file through the EASE GLL Viewer's own
 * table export, or, where there is no GLL, from the datasheet's sensitivity and nominal
 * coverage angle. Every array runs over SPEAKER_BANDS_HZ.
 */
/** Directivity in every direction, per band: rows θ = 0…180° off the axis in `thetaStepDeg`,
 *  each row φ = 0…<360° in `phiStepDeg` (0 = the loudspeaker's right, 90 = up, as in
 *  `directivityDb`), dB against the axis, row after row. */
export interface SpeakerBalloon {
  thetaStepDeg: number;
  phiStepDeg: number;
  db: number[][];
}

export interface SpeakerAcousticSpec {
  /** dB SPL at 2.83 V, 1 m, on axis. NaN / null = the data does not carry that band. */
  sensitivityDb: number[];
  /** Horizontal cut per band: 72 values, 0°…355° in 5° steps, dB against the axis. */
  polarH: number[][];
  /** Vertical cut per band, same layout; 0°…180° is the upper half. */
  polarV: number[][];
  /** The whole balloon (every model from a GLL since 08.12.2026). When present it is used
   *  instead of the cuts, which stay for the coverage cone and as the fallback. */
  balloon?: SpeakerBalloon;
  /** dB SPL at 1 m per band at rated input. Undefined = not stated. */
  maxSplDb?: number[];
  /** "gll" = exported from the manufacturer's GLL; "datasheet" = built from a sensitivity
   *  figure and a nominal coverage angle, and labelled as such wherever it is shown. */
  source: "gll" | "datasheet";
  /** Where the figures come from, shown in the device dialog. */
  /** `variant`: the model picked inside a GLL that holds several. */
  origin?: { file?: string; viewer?: string; date?: string; note?: string; variant?: string };
  /** How the model is meant to be mounted, where the template itself does not say: "down"
   *  for what lies in or hangs from the ceiling. A default only — every loudspeaker on a
   *  plan can be told otherwise. */
  mountAim?: "down" | "horizontal";
}

/** How an amplifier channel drives its line. */
export type SpeakerLineMode = "lo-z" | "70v" | "100v";
export const SPEAKER_LINE_MODES: SpeakerLineMode[] = ["lo-z", "70v", "100v"];

export interface AmplifierLoadSpec {
  /** Amplifier channels. Undefined = the count of speaker-level output ports. */
  channels?: number;
  /** Rated continuous power per channel, all channels driven, by load. Omit what the
   *  amplifier does not support (no v100 = no 100 V mode). */
  ratedW?: { ohm2?: number; ohm4?: number; ohm8?: number; v70?: number; v100?: number };
  /** Total rated power across all channels (the PowerShare pool). Undefined = channels ×
   *  highest per-channel rating. */
  totalRatedW?: number;
  /** Highest burst power one channel may take when the others idle (asymmetric loading).
   *  Undefined = the highest per-channel rating. */
  maxBurstPerChannelW?: number;
  /** Burst power the whole amplifier can deliver at once. Undefined = totalRatedW. */
  maxBurstTotalW?: number;
  /** Long-term average output power the amplifier sustains thermally / from the mains.
   *  Undefined = 17.5 % of totalRatedW, the PowerShareX ratio. */
  maxAvgTotalW?: number;
  /** Peak output voltage per channel in volts. Undefined = derived from the 8 Ω / 100 V rating. */
  peakVoltageV?: number;
  /** Peak output current per channel in amperes. Undefined = derived from the lowest-impedance rating. */
  peakCurrentA?: number;
  /** Lowest load impedance a channel accepts. Undefined = the lowest impedance with a rating. */
  minImpedanceOhm?: number;
  /** 70 V / 100 V bridges two channels into one output (Blaze PowerZone Connect, Audac SCP
   *  and MFA): channels 1+2, 3+4, … are one line each. The 70 V / 100 V rating is then that
   *  of the pair, shared by whatever hangs on either channel, and a pair run that way has no
   *  low-impedance channel left. */
  hiZBridgesPairs?: boolean;
}

/** How one amplifier channel is run. */
export interface AmpChannelSetting {
  /** Default: lo-z, or 100v when the amplifier only has a 100 V rating. */
  mode?: SpeakerLineMode;
  /** Hi-Z: tap per speaker in watts. Undefined = each speaker's highest tap. */
  tapW?: number;
  /** Lo-Z: bridged with the other channel of its pair (1+2, 3+4 …) into one output —
   *  twice the voltage, and that other channel feeds nothing. */
  bridged?: boolean;
}

/** An amplifier line on a loudspeaker plan: its printed number and the amplifier channel
 *  that feeds it on the schematic. Symbols carry the lineNo; the line registry carries what
 *  the number means.
 *
 *  `mode`, `tapW` and `bridged` are stored here only while the line is wired to no channel
 *  (a plan drawn before its schematic). Wired, they are the channel's
 *  (`DeviceData.ampChannels`, read through `resolveLine`) — two plans that show the same
 *  channel cannot disagree about it. */
export interface FloorplanLine {
  lineNo: string;
  /** Schematic node id of the amplifier and the id of its speaker-level output port.
   *  Undefined = a line that is only numbered, not wired yet. */
  ampNodeId?: string;
  ampPortId?: string;
  /** Default: lo-z, or 100v when the amplifier only has a 100 V rating. */
  mode?: SpeakerLineMode;
  /** Hi-Z: tap per speaker in watts. Undefined = each speaker's highest tap. */
  tapW?: number;
  /** Lo-Z: the channel is bridged with the other one of its pair (1+2, 3+4 …) into one
   *  output — twice the voltage, and that other channel feeds nothing. */
  bridged?: boolean;
  /** Free text, e.g. "Terrasse" — printed in the legend's line table. */
  name?: string;
}

/** Shape a floorplan symbol is drawn with. The four abstract shapes keep device families
 *  apart on a monochrome print; the pictograms (top views of a projector, an equipment
 *  rack, a display, a camera) read as the thing itself, the way installers expect on an
 *  architect's plan. Geometry lives in `symbolPrimitives()` (src/floorplan.ts) so screen,
 *  legend and PDF draw the same picture. */
export type FloorplanSymbolShape = "circle" | "square" | "triangle" | "diamond" | "projector" | "rack" | "display" | "camera";

export const FLOORPLAN_SYMBOL_SHAPES: FloorplanSymbolShape[] = ["circle", "square", "triangle", "diamond", "projector", "rack", "display", "camera"];

/** A model's standing floorplan symbol (see DeviceTemplate.planSymbol). */
export interface PlanSymbolSpec {
  shape: FloorplanSymbolShape;
  /** #rrggbb; omitted → derived from the model's id so it stays stable. */
  color?: string;
  /** One or two characters drawn inside the symbol, e.g. "S" for a subwoofer. */
  glyph?: string;
  /** An uploaded picture for this model, as a data URL. A group created from the model
   *  inherits it, and it wins over shape, color and glyph. */
  imageSrc?: string;
  /** BHE library symbol for this model, by id. A group created from the model inherits it,
   *  so a camera comes out as the BHE camera without anyone picking one. */
  libraryId?: string;
  /** Outline around the symbol body, #rrggbb. */
  outlineColor?: string;
  /** Outline thickness in paper mm; 0 = none. */
  outlineWidthMm?: number;
  /** Draw the model as its own outline from above, in true size at the page's scale
   *  (FloorplanSymbolGroup.trueSize). Needs the template's dimensions. */
  trueSize?: boolean;
  /** Which two sides are seen from above (FloorplanSymbolGroup.footprint): "height" for a
   *  device lying in the ceiling, like a ceiling loudspeaker; omitted = width × depth. */
  footprint?: "depth" | "height";
  /** The model as the plan sees it, off the maker's CAD drawing. Drawn in true size over
   *  the symbol's area when the group is in true size (FloorplanSymbolGroup.symbolView). */
  view?: PlanSymbolView;
}

/** A device's top view (or, for a ceiling device, its view from below) from the maker's CAD
 *  drawing, in real mm: y down, origin top-left, the device's front toward the bottom. */
export interface PlanSymbolView {
  w: number;
  h: number;
  /** Polylines, flat [x0, y0, x1, y1, …]. */
  linien: number[][];
}

/** The architect's drawing a floorplan page is built on. Both PDF pages and images
 *  are stored rasterized as a data URL — the sheet only ever needs pixels, and this
 *  keeps the schematic file self-contained (no external file references to lose).
 *  `mmPerPx` is what calibration solves for; everything else is placement on paper. */
export interface FloorplanUnderlay {
  /** Rasterized drawing as a data URL (PNG or JPEG). */
  src: string;
  /** Where the drawing came from — a PDF page, an image file, or a DXF drawn as vectors. */
  kind: "pdf" | "image" | "dxf";
  /** Original file name, shown in the toolbar so the source stays traceable. */
  sourceName?: string;
  /** 1-based page number when kind === "pdf". */
  pageNumber?: number;
  /** Total pages of the source PDF, so the toolbar can offer a page switch. */
  pageCount?: number;
  naturalWidthPx: number;
  naturalHeightPx: number;
  /** Top-left corner on the sheet, in paper mm from the paper's top-left corner. */
  positionMm: { x: number; y: number };
  /** Rendered size on the sheet, in paper mm. */
  sizeMm: { w: number; h: number };
  /** 0–1; lets symbols stay readable over a dense architect's drawing. */
  opacity?: number;
  /** Locked underlays ignore drag/resize so symbols can be placed without nudging the plan. */
  locked?: boolean;
  /** Turn in degrees clockwise about the middle of `positionMm`/`sizeMm`, which describe the
   *  drawing unturned. Any angle: a scanned plan is rarely square to the scanner, and
   *  straightening it is the first thing done with it. Undefined = 0. */
  rotationDeg?: number;
  /** Real-world mm per underlay pixel, set by the calibration tool. Undefined until the
   *  user calibrates — measurements are unavailable rather than wrong. */
  mmPerPx?: number;
  /** The source PDF's own layers (optional content groups) and whether each one was drawn
   *  into the raster. Architects ship furniture, electrical and dimensions as layers; a
   *  loudspeaker plan wants a quieter background than a cable plan. Kept so the toolbar can
   *  show the choice and re-render it while the source file is still in memory — the raster
   *  itself is already baked, so this is a record of what went in, not a live switch. */
  pdfLayers?: PdfLayerChoice[];
  /** Resolution the source PDF was rasterized at, in dpi of the real sheet. Shown in the
   *  toolbar and re-used when the page or the layer choice changes. */
  dpi?: number;
  /** Points at the source file kept in IndexedDB (see src/underlaySource.ts), so the plan
   *  can be redrawn after a reload — another page of the set, a different layer choice, a
   *  different resolution. Absent when the file was too large to keep, or when the project
   *  came from another machine. */
  sourceKey?: string;
  /** Unit a DXF was read in. Kept so the toolbar can show it and redraw in another one when
   *  the drawing did not say and the guess was wrong. */
  dxfUnit?: DxfUnit;
  /** The DXF did not state its unit; `dxfUnit` is an assumption. */
  dxfUnitAssumed?: boolean;
}

/** Units a DXF states in $INSUNITS, as far as a building drawing uses them. */
export type DxfUnit = "mm" | "cm" | "m" | "in" | "ft";

/** One layer of the source PDF, as offered at import. */
export interface PdfLayerChoice {
  /** pdfjs optional-content-group id. Stable within one document. */
  id: string;
  /** The name the PDF gives it, e.g. "A-WALL" or "Möblierung". */
  name: string;
  /** Whether it was drawn into the raster. */
  visible: boolean;
}

/** One legend entry: a color + shape that a set of symbols on the plan share.
 *  Groups are the unit the legend box is generated from. */
export interface FloorplanSymbolGroup {
  id: string;
  /** Legend headline, e.g. "LS Gastro". */
  label: string;
  color: string;
  shape: FloorplanSymbolShape;
  /** Legend sub-line, e.g. "Bose DM6SE schwarz | Kabel: 2x2,5 mm²". */
  description?: string;
  /** Mounting note for this model, printed under the group's legend row and wrapped to
   *  the box ("Montagehöhe bis 3,7 m, Sprecherabstand bis 4,9 m"). Comes from the device
   *  library's installNotes when the group is made for a model. It stands at the device
   *  it is about rather than in the notes block at the foot of the legend, which keeps
   *  the planner's own notes. */
  installNote?: string;
  /** Product shot for the legend, as a data URL — the print-safe copy jsPDF can embed. */
  imageSrc?: string;
  /** Remote reference for the product shot: the device template's image today, the Odoo
   *  product image later. Shown on screen directly; the PDF export fetches it into a data
   *  URL when the host allows, and an uploaded imageSrc always wins. */
  imageUrl?: string;
  /** Caption next to the product shot, e.g. "DM6SE". */
  imageCaption?: string;
  /** Template this group stands for. Devices dropped on the plan land in the group
   *  whose templateId matches, so the legend stays in sync with the schematic. */
  templateId?: string;
  /** Seed for auto-numbering: the next symbol is numbered from the group's last one,
   *  falling back to this prefix (e.g. "SB." → "SB.1", "AP" → "AP1"). */
  labelPrefix?: string;
  /** How new symbols of the group are numbered. "line": per amplifier line (4.1, 4.2 …),
   *  and a device wired to an amplifier channel takes that channel's line by itself — what
   *  loudspeakers want. Undefined = "sequence": on from the group's last number. Set from
   *  the device when the group is made, so speakers and access points can share one plan
   *  each with their own numbering (SPEC-plan-gewerke.md). */
  numbering?: FloorplanNumbering;
  /** One or two characters drawn inside every symbol of the group, e.g. "S". */
  glyph?: string;
  /** An uploaded picture drawn instead of the shape, as a data URL (rasterized on import
   *  so screen and PDF show the same pixels). Replaces shape, color and glyph — the
   *  picture is the symbol. */
  symbolImageSrc?: string;
  /** A symbol from the BHE library, by id (see src/symbolLibrary.ts). Drawn instead of the
   *  shape, the same way an uploaded picture is, but only the id travels in the project —
   *  the drawing is fetched from the build. An uploaded picture wins over it. */
  symbolLibraryId?: string;
  /** The legend text per library symbol drawn in this layer, by symbol id. Without an entry
   *  the library's name stands there (SPEC-plansymbole-je-symbol.md §3). */
  zeichenTexte?: Record<string, string>;
  /** Draw that library symbol in this group's colour instead of black. Off by default: a
   *  BHE symbol is defined as a black drawing, and that is how a plan handed over is read.
   *  Colour is for the screen and for telling trades apart. */
  tintSymbol?: boolean;
  /** Fill the library symbol inside its outline with this colour, #rrggbb. The symbols
   *  are open line art, so the inside is found in pixels (symbolFill.ts); a symbol with
   *  no closed area stays unfilled. Undefined = no fill — the BHE symbol as defined. */
  symbolFill?: string;
  /** Outline around the symbol body, #rrggbb. Undefined = the default dark ink. */
  outlineColor?: string;
  /** Outline thickness in paper mm. 0 = no outline at all; undefined = a line that scales
   *  with the symbol size. */
  outlineWidthMm?: number;
  /** Rotation new symbols of this group start at, in degrees clockwise. Lets a group of
   *  projectors default to the direction they face in the room. */
  rotationDeg?: number;
  /** Draw each symbol as the device's own outline in plan, in true size at the page's
   *  scale, instead of a pictogram of fixed paper size. Needs the device's dimensions; a
   *  symbol whose device has none keeps the pictogram. */
  trueSize?: boolean;
  /** Which two sides of the device are seen from above. "depth" (default): width × depth —
   *  a device standing, hanging or on a wall the way its datasheet shows it. "height":
   *  width × height — a device lying flat in the ceiling or on a table, face down or up,
   *  like a ceiling loudspeaker or an access point. */
  footprint?: "depth" | "height";
  /** The model's CAD top view (PlanSymbolSpec.view), inherited from the template. In true
   *  size it is drawn over the symbol's area at the page's scale, and its size is the area's. */
  symbolView?: PlanSymbolView;
  /** Hidden groups are a layer switched off: their symbols are not drawn on the sheet, not
   *  exported and not listed in the legend, but they stay in the project. One drawing then
   *  yields several sheets — a loudspeaker plan and a video plan from the same underlay. */
  hidden?: boolean;
  /** Hide this group from the legend box without deleting it. */
  hiddenInLegend?: boolean;
}

/** A symbol placed on the plan. Positions are paper mm — real-world distances follow
 *  from the page's scale — and `deviceNodeId` shares the device by reference with the
 *  schematic, exactly like a rack placement. */
/** One connector of a data outlet: the patch panel and the port on it. The running number
 *  ("PP1.07") is not stored — it follows from where the port stands on the panel
 *  (src/patchDosen.ts `panelReihe`), so the outlet stays on its port when ports are hidden
 *  or reordered (SPEC-elektro-schema-verbindung.md 1a). */
export interface DatenPort {
  panelNodeId: string;
  /** "" only for an entry from before v55 whose number found no port. */
  portId: string;
  /** The number of such an entry, so the check can name it. */
  altNr?: number;
}

export interface FloorplanSymbol {
  id: string;
  groupId: string;
  /** A data outlet's ports on the patch panels (SPEC-cat-verkabelung.md): per connector the
   *  panel (a device of the schematic) and its running number there. Kept on the plan only —
   *  nothing is created in the schematic. */
  daten?: { ports: DatenPort[] };
  /** Links to the device's node ID in the schematic. Undefined for symbols that only
   *  document a position (e.g. a planned outlet with no device yet). */
  deviceNodeId?: string;
  /** Symbol center on the sheet, in paper mm from the paper's top-left corner. */
  positionMm: { x: number; y: number };
  /** Displayed number, e.g. "4.1". Auto-assigned on placement, editable afterwards. On a
   *  loudspeaker plan it is composed from lineNo + seq through the page's labelTemplate. */
  label: string;
  /** Amplifier line / circuit the speaker hangs on ("4", "SB"). Loudspeaker plans number
   *  speakers per line: 4.1, 4.2, … */
  lineNo?: string;
  /** Speaker number within its line (1-based). */
  seq?: number;
  /** Label offset from the symbol center, in paper mm. */
  labelOffsetMm?: { x: number; y: number };
  /** Text alignment at the label anchor — set by the position presets so a label west
   *  of the symbol ends at the anchor instead of running into it. */
  labelAlign?: "start" | "middle" | "end";
  /** Clockwise rotation of the label about its anchor, in degrees. */
  labelRotationDeg?: number;
  /** Clockwise rotation of the symbol picture about its center, in degrees. Points a
   *  projector, a display or a camera the way it actually faces on the plan. The number
   *  next to it stays upright — only the picture turns. */
  rotationDeg?: number;
  /** The symbol's own library symbol (BHE or EN 60617 id). Wins over its layer's picture,
   *  so one layer — "Elektro" — holds sockets, switches and luminaires side by side
   *  (SPEC-plansymbole-je-symbol.md). Undefined: the layer's picture, as before. Read it
   *  through `zeichenVon` (src/planZeichen.ts), never directly. */
  symbolLibraryId?: string;
  /** Per-symbol note, surfaced in the floorplan schedule. */
  notes?: string;
  /** How this loudspeaker is mounted, for the level map. Undefined fields fall back to the
   *  model's default (src/speakerPlacement.ts). */
  speaker?: FloorplanSpeakerMount;
  /** The circuit this outlet or luminaire hangs on: an outgoing cable of a Verteiler page of
   *  the same project (SPEC-verteiler-grundriss.md). Only the reference is kept — breaker,
   *  cable and Kennzeichen are read from the Verteiler. A reference whose target is gone
   *  counts as none and is reported. */
  stromkreis?: { pageId: string; abgangId: string };
  /** Mounting height above the floor in metres, for the vertical share of a cable ending
   *  here. A loudspeaker's `speaker.mountHeightM` counts when this is not set. */
  montagehoeheM?: number;
}

/** A loudspeaker's mounting on the plan. */
export interface FloorplanSpeakerMount {
  /** Acoustic centre above the floor, metres. */
  mountHeightM?: number;
  /** A box: tilt of the axis below the horizon. A ceiling speaker: tilt off the vertical,
   *  towards the symbol's heading. Degrees. */
  tiltDeg?: number;
  /** "down" = radiates at the floor, "horizontal" = along the symbol's heading. */
  aim?: "down" | "horizontal";
  /** Level trim on this loudspeaker, dB. Undefined counts as 0. */
  gainDb?: number;
  /** Delay on this loudspeaker's signal, milliseconds. Undefined counts as 0. It shows
   *  where the map adds with phase ("Show cancellations"). */
  delayMs?: number;
  /** Crossover on this loudspeaker, Hz, 24 dB per octave: nothing above `lowPassHz` (a
   *  subwoofer), nothing below `highPassHz` (the tops above it). Undefined = full range. */
  lowPassHz?: number;
  highPassHz?: number;
  /** Polarity reversed — one half of a cardioid subwoofer set-up. */
  invert?: boolean;
  /** Switched off in the simulation: left out of the level map and drawn pale there. */
  muted?: boolean;
}

/** The "LEGENDE & MONTAGE" box: generated rows per symbol group plus free-text
 *  installation notes. */
export interface FloorplanLegendBox {
  visible: boolean;
  /** Headline over the legend. Undefined — and equally one of our own default headings —
   *  means "the plan kind's heading in the interface language"; see legendTitleOf. A
   *  heading someone typed is kept exactly as typed, in whatever language. */
  title?: string;
  /** Top-left corner on the sheet, in paper mm. */
  positionMm: { x: number; y: number };
  widthMm: number;
  /** Show each group's product shot in the legend. */
  showImages: boolean;
  /** Only list groups that actually have symbols on this plan. */
  onlyUsedGroups: boolean;
  /** Heading above the free-text notes, e.g. "MONTAGEHINWEISE". */
  notesTitle?: string;
  /** One line per note. */
  notes?: string[];
  /** Stretch the box below its content, in paper mm — lets the legend sit exactly over
   *  the architect's legend instead of leaving a strip of it showing. */
  minHeightMm?: number;
  /** Print the company block (logo, name, address, contact) at the foot of the legend.
   *  Off unless switched on: the drawing block already names who drew the sheet. */
  showCompany?: boolean;
  /** Print the line table (line → amplifier channel, speaker count, load). Undefined counts
   *  as on for loudspeaker plans with lines. */
  showLines?: boolean;
  /** Heading of the line table, e.g. "LINIEN / ENDSTUFENKANÄLE". */
  linesTitle?: string;
  /** Print the Wi-Fi signal colour key. Undefined counts as on for a coverage plan whose
   *  heatmap is visible — a coverage plan without its scale cannot be read by the
   *  customer it is handed to. */
  showRssiScale?: boolean;
  /** Heading above the colour key, e.g. "SIGNALSTÄRKE". */
  rssiScaleTitle?: string;
  /** List the beams and trusses on the plan, one row per kind and truss type with the total
   *  length. Undefined counts as on whenever the plan has some. */
  showStructures?: boolean;
}

/** Who drew the plan: the planning company's identity as it prints on every sheet —
 *  logo, name, address, contact. An editor-level setting (it rarely changes), snapshotted
 *  into each project file so a plan exported elsewhere still carries it. */
export interface CompanyProfile {
  name: string;
  /** Street, postcode + town, … one entry per printed line. */
  addressLines: string[];
  phone?: string;
  email?: string;
  web?: string;
  /** Logo as a data URL. */
  logo?: string;
}

export const EMPTY_COMPANY_PROFILE: CompanyProfile = { name: "", addressLines: [] };

/** A white cover laid over part of the underlay — hides the architect's own legend,
 *  title block or notes so the plan carries one set of boxes: ours. */
export interface FloorplanMask {
  id: string;
  /** Top-left corner on the sheet, in paper mm. */
  positionMm: { x: number; y: number };
  sizeMm: { w: number; h: number };
  /** Clockwise rotation about the cover's center, in degrees. An architect's title block is
   *  not always square to the sheet, and a cover that cannot turn then takes neighbouring
   *  linework with it. */
  rotationDeg?: number;
  /** 0–1. Below 1 the cover fades what is underneath instead of erasing it, which is what
   *  you want to keep a dimension readable while quieting the rest. Default 1, opaque. */
  opacity?: number;
  /** A locked cover ignores drag and resize, the way a locked underlay does. Once a cover
   *  sits right over the architect's title block it should stay there while symbols are
   *  placed on top of it. */
  locked?: boolean;
}

/** How a coverage area is shaped. "sector" is the wedge a PIR or a lens throws, "circle"
 *  the all-round reach of a ceiling detector or a siren, "rect" the corridor a curtain
 *  lens or a rectangular sensor field covers, "box" a rectangle around the device — the
 *  floor a ceiling microphone listens to. */
export type CoverageShape = "sector" | "circle" | "rect" | "box";

export const COVERAGE_SHAPES: CoverageShape[] = ["sector", "circle", "rect", "box"];

/**
 * What a detector reaches, as its maker states it: a PIR's "15 m, 90°" is a sector, a
 * ceiling detector's footprint a circle (radius at the stated mounting height), a curtain
 * or long-range lens a corridor. A template carries this, and an area drawn for the device
 * starts from it — the planner turns and trims it, they do not look the figures up again.
 */
export interface DetectionSpec {
  shape: "sector" | "circle" | "rect";
  /** Reach in metres: a sector's and a corridor's depth, a circle's radius. */
  rangeM: number;
  /** Opening angle in degrees, "sector" only. */
  apertureDeg?: number;
  /** Width of the corridor in metres, "rect" only. */
  widthM?: number;
}

/**
 * A camera lens with a fixed focal length: no zoom, no varifocal ring. The maker states the
 * horizontal field of view; the reach still follows from the sensor and the DORI level.
 */
export interface CameraLensSpec {
  /** Horizontal field of view in degrees. */
  hfovDeg: number;
  /** Sensor resolution in megapixels. */
  megapixels: number;
  /** Sensor aspect ratio as width ÷ height. Undefined counts as 16:9. */
  aspectRatio?: number;
}

/**
 * What a ceiling array microphone covers, as its maker states it. A template carries this,
 * and an area drawn for the device starts from it.
 *
 * Sizes are metres on the floor. `maxTalkerDistanceM` is the straight line from the
 * microphone to the talker's mouth, so how far out a talker may sit depends on how high
 * the microphone hangs.
 */
export interface MicCoverageSpec {
  /** The area the microphone covers out of the box. */
  areaM: { w: number; d: number };
  /** Smallest side the area can be set to. Undefined together with `fixed` = not adjustable. */
  minSideM?: number;
  /** The size is what it is — the device offers no way to change it. */
  fixed?: boolean;
  /** How many areas one microphone carries. Undefined counts as 1. */
  maxAreas?: number;
  /** Size of an area that is steered at one seat rather than following talkers. */
  dedicatedAreaM?: { w: number; d: number };
  /** Farthest a talker should be from the microphone, mouth to array, in metres. */
  maxTalkerDistanceM?: number;
  /** Highest recommended mounting height in metres. */
  maxMountHeightM?: number;
}

/** A microphone's side of a coverage area: where it hangs and what it was built for. The
 *  maker's figures are copied in when the area is made, so the plan and the export need no
 *  template to draw it and a custom device can be given its own. */
export interface CoverageMic {
  /** Height of the microphone above the floor, in metres. */
  mountHeightM: number;
  /** Height of a talker's mouth above the floor. Undefined counts as seated, 1.2 m. */
  talkerHeightM?: number;
  maxTalkerDistanceM?: number;
  maxMountHeightM?: number;
  minSideM?: number;
  maxSideM?: number;
  fixed?: boolean;
  maxAreas?: number;
  /** Steered at one seat: a small area that does not follow talkers. */
  dedicated?: boolean;
}

// ── Wi-Fi coverage ───────────────────────────────────────────────────

/** The bands a heatmap can be computed for. 6 GHz is what Wi-Fi 7 leads with and is the
 *  one walls punish hardest, so it is modelled even where a plan does not show it. */
export type WifiBand = "2.4" | "5" | "6";

export const WIFI_BANDS: WifiBand[] = ["2.4", "5", "6"];

/** Centre frequency per band in MHz — what the free-space term is computed from. */
export const WIFI_BAND_MHZ: Record<WifiBand, number> = { "2.4": 2442, "5": 5500, "6": 6000 };

export const WIFI_BAND_LABELS: Record<WifiBand, string> = {
  "2.4": "2,4 GHz",
  "5": "5 GHz",
  "6": "6 GHz",
};

/** What an access point radiates, per band. Sits on the device template the way
 *  speakerLoad does: the model supplies it, the installation may override the power. */
export interface WifiRadioSpec {
  /** Bands this model actually has radios for. */
  bands: WifiBand[];
  /** Conducted transmit power in dBm per band, at the default (full) setting. */
  txDbm: Partial<Record<WifiBand, number>>;
  /** Antenna gain in dBi per band. */
  gainDbi: Partial<Record<WifiBand, number>>;
  /** How the model is mounted. A ceiling unit radiates all round; a wall or in-wall unit
   *  throws into the room, so its coverage starts as a sector rather than a circle.
   *  Undefined counts as ceiling. */
  mount?: "ceiling" | "wall";
}

/** The spread a wall-mounted access point is drawn with — wide, but not all round. */
export const WALL_AP_APERTURE_DEG = 120;

/** Wall build-ups a plan distinguishes. The list is deliberately short: these are the
 *  cases whose attenuation genuinely differs, not a materials catalogue. */
export type WallMaterial =
  | "drywall"
  | "wood"
  | "glass"
  | "glass-coated"
  | "brick-hollow"
  | "brick-solid"
  | "concrete"
  | "concrete-reinforced"
  | "metal";

export const WALL_MATERIALS: WallMaterial[] = [
  "drywall", "wood", "glass", "glass-coated",
  "brick-hollow", "brick-solid", "concrete", "concrete-reinforced", "metal",
];

/**
 * How much one wall costs a signal: a fixed term for the surface transitions plus a term
 * that grows with thickness. A purely per-centimetre model overshoots badly on thick
 * dense walls (25 cm of concrete comes out at 45 dB instead of the ~25 dB you measure),
 * which would make every concrete building look unplannable.
 *
 * Values are for 5 GHz; the other bands scale by WIFI_BAND_ATTENUATION_FACTOR. They are
 * defaults, not truth — a project can override them once someone has measured on site.
 */
export interface WallMaterialSpec {
  /** Fixed loss in dB, independent of thickness. */
  baseDb: number;
  /** Additional loss in dB per centimetre of thickness. */
  perCmDb: number;
}

/** Calibrated so each material lands inside its measured range at a typical thickness:
 *  drywall 10 cm → 3.5 dB, solid brick 20 cm → 14 dB, concrete 20 cm → 20 dB. */
export const WALL_MATERIAL_DEFAULTS: Record<WallMaterial, WallMaterialSpec> = {
  drywall: { baseDb: 2.0, perCmDb: 0.15 },
  wood: { baseDb: 2.0, perCmDb: 0.3 },
  glass: { baseDb: 2.0, perCmDb: 0.5 },
  "glass-coated": { baseDb: 20.0, perCmDb: 0.5 },
  "brick-hollow": { baseDb: 3.0, perCmDb: 0.35 },
  "brick-solid": { baseDb: 4.0, perCmDb: 0.5 },
  concrete: { baseDb: 6.0, perCmDb: 0.7 },
  "concrete-reinforced": { baseDb: 8.0, perCmDb: 0.9 },
  metal: { baseDb: 30.0, perCmDb: 0 },
};

/** Attenuation scales with frequency: 2.4 GHz gets through more easily than 5, and 6 GHz
 *  less. Applied to the 5 GHz figures above. */
export const WIFI_BAND_ATTENUATION_FACTOR: Record<WifiBand, number> = {
  "2.4": 0.7,
  "5": 1.0,
  "6": 1.1,
};

/** Material names as they belong on a plan legend. English source strings; the German
 *  dictionary carries the Bau-Begriffe. */
export const WALL_MATERIAL_LABELS: Record<WallMaterial, string> = {
  drywall: "Drywall / stud partition",
  wood: "Wood / door",
  glass: "Glass",
  "glass-coated": "Coated glass",
  "brick-hollow": "Hollow brick",
  "brick-solid": "Solid brick",
  concrete: "Concrete",
  "concrete-reinforced": "Reinforced concrete",
  metal: "Metal / lift shaft",
};

/** How each build-up is drawn. Architects draw walls dark; the tint is what tells a
 *  stud partition from a concrete core at a glance. */
export const WALL_MATERIAL_COLORS: Record<WallMaterial, string> = {
  drywall: "#94a3b8",
  wood: "#a16207",
  glass: "#38bdf8",
  "glass-coated": "#0369a1",
  "brick-hollow": "#f97316",
  "brick-solid": "#c2410c",
  concrete: "#525252",
  "concrete-reinforced": "#262626",
  metal: "#6d28d9",
};

/** Typical wall thicknesses in mm, offered when a wall is drawn. */
export const WALL_THICKNESS_PRESETS_MM = [12, 25, 100, 115, 175, 200, 240, 300];

export const DEFAULT_WALL_THICKNESS_MM = 100;
export const DEFAULT_WALL_MATERIAL: WallMaterial = "drywall";

/**
 * A wall on the plan, drawn as a polyline so a whole run of one build-up is one object.
 * Positions are paper mm like everything else; the thickness is real millimetres on site,
 * because that is what the attenuation depends on and what an architect's plan states.
 */
/** A room on a floor plan: its outline with number, name and height (SPEC-raeume.md). What
 *  stands in it is not stored but read off the positions (raeume.ts → raumAn). */
export interface FloorplanRoom {
  id: string;
  /** "0.03" */
  nummer?: string;
  /** "Küche". Empty for an area offered without a stamp. */
  name: string;
  /** Outline in paper mm. Missing when only the stamp was found. */
  umrissMm?: { x: number; y: number }[];
  /** Where the stamp stands, or the middle of the outline. */
  ortMm: { x: number; y: number };
  /** Room height in metres. Empty = the plan's room height. */
  hoeheM?: number;
  /** The area the architect states, m² — kept to check the outline against. */
  flaecheStempelM2?: number;
  quelle: "erkannt" | "hand" | "mcp";
  /** What to look at: outline and stamp disagree, two stamps in one outline, no outline. */
  pruefen?: "flaeche" | "doppelt" | "ohne-umriss";
  /** Closed in by walls but not stamped: offered, and a room once it is named. */
  vorschlag?: boolean;
  /** Changed by hand since it was detected: detecting again leaves it alone. */
  geaendert?: boolean;
}

export interface FloorplanWall {
  id: string;
  /** Polyline vertices in paper mm. Two points is a single wall, more is a run. */
  pointsMm: { x: number; y: number }[];
  material: WallMaterial;
  /** Real-world thickness in mm — 100 for a stud partition, 240 for solid brick. */
  thicknessMm: number;
  label?: string;
  /** Hidden walls are not drawn and not counted in the heatmap. */
  hidden?: boolean;
  locked?: boolean;
}

/** What a structural element on the plan is (asked for 01.12.2026: "Objekte wie Balken,
 *  Traversen … zeichnen"). A beam lies overhead and is drawn dashed; a truss is drawn as its
 *  two chords with the lacing between them. */
export type FloorplanStructureKind = "beam" | "truss";
export const FLOORPLAN_STRUCTURE_KINDS: readonly FloorplanStructureKind[] = ["beam", "truss"];

/** Common truss systems by their real width. The first digit is the series (2 = 220 mm,
 *  3 = 290 mm, 4 = 400 mm), the second the number of chords. */
export const TRUSS_TYPES: readonly { id: string; label: string; widthMm: number }[] = [
  { id: "F32", label: "F32", widthMm: 290 },
  { id: "F33", label: "F33", widthMm: 290 },
  { id: "F34", label: "F34", widthMm: 290 },
  { id: "F23", label: "F23", widthMm: 220 },
  { id: "F24", label: "F24", widthMm: 220 },
  { id: "F44", label: "F44", widthMm: 400 },
];
export const DEFAULT_TRUSS_TYPE = "F34";
export const DEFAULT_BEAM_WIDTH_MM = 240;

/**
 * A beam or a truss on the plan: a polyline at its real width, like a wall — but it does not
 * attenuate Wi-Fi and it is not part of the planning layer; it is what gets built or hung.
 * Drawn only for now; counting truss segments as material comes later.
 */
export interface FloorplanStructure {
  id: string;
  kind: FloorplanStructureKind;
  /** Centre line in paper mm. Two points is one straight piece, more is a run. */
  pointsMm: { x: number; y: number }[];
  /** Real width in mm. A truss takes it from its type unless set here. */
  widthMm?: number;
  /** Truss system, e.g. "F34" (TRUSS_TYPES). Trusses only. */
  trussType?: string;
  /** Height of the underside above the floor in metres ("UK 4,50 m"). */
  heightM?: number;
  label?: string;
  /** Layer it is filed under: switched off with that group, on screen and in the PDF. */
  groupId?: string;
  hidden?: boolean;
  locked?: boolean;
  // ── How it is drawn (asked for 01.12.2026: "es fehlen Optionen zur Darstellung") ──
  /** Line colour, #rrggbb. Default dark grey. */
  color?: string;
  /** Edge line weight on paper in mm. Default 0.35; the truss lacing takes 60 % of it. */
  lineWidthMm?: number;
  /** Edges solid or dashed. Default: a beam dashed (overhead), a truss solid. */
  lineStyle?: "solid" | "dashed";
  /** Fill between the edges, #rrggbb; undefined leaves it open. */
  fillColor?: string;
  /** Opacity of the fill, 0–1. Default 0.25. */
  fillOpacity?: number;
  // ── Caption ──
  /** False hides the caption entirely. */
  showCaption?: boolean;
  /** Which parts the caption names; each undefined counts as on. */
  captionType?: boolean;
  captionLength?: boolean;
  captionHeight?: boolean;
  /** Which side of the run the caption sits on. Default above (left of the direction drawn). */
  captionSide?: "above" | "below";
  /** Caption size on paper in mm. Default 2.5. */
  captionSizeMm?: number;
}

/** The display settings of a structure — what "apply to all of this kind" copies. */
export const STRUCTURE_STYLE_KEYS = [
  "color", "lineWidthMm", "lineStyle", "fillColor", "fillOpacity",
  "showCaption", "captionType", "captionLength", "captionHeight", "captionSide", "captionSizeMm",
] as const;

/** How a cable on the floor plan is laid (SPEC-grundriss-kabel.md). Decides the line style
 *  and the vertical share of its length at each end. */
export type KabelVerlegung = "decke" | "wand" | "boden" | "kanal" | "buehne";
export const KABEL_VERLEGUNGEN: readonly KabelVerlegung[] = ["decke", "wand", "boden", "kanal", "buehne"];

/** What an end of a cable hangs on: a symbol of the plan, or a pointer out of it ("UV1",
 *  "→ OG") with the height the cable still runs there (riser, way to the board). */
export type KabelEnde =
  | { art: "symbol"; symbolId: string }
  | { art: "verweis"; text: string; hoeheM?: number }
  /** A riser point: the cable goes on from the same point on another storey. */
  | { art: "steigepunkt"; id: string };

/** Where cables change storey (SPEC-geschoss-uebergaenge.md). One riser point stands on
 *  several plans under the same id and name; each plan keeps where it stands on its sheet. */
export interface FloorplanSteigepunkt {
  id: string;
  /** "ST1" */
  name: string;
  positionMm: { x: number; y: number };
  /** Its place on this sheet is confirmed. Set where it was drawn, after a move, and when it
   *  was placed through an aligned point; false = put at the same sheet position, to be moved. */
  ausgerichtet?: boolean;
}

/** What a cable is in the rest of the project. Number, type and colour are read from
 *  there every time and never copied to the cable. */
export type KabelBezug =
  | { art: "abgang"; pageId: string; abgangId: string }
  | { art: "verbindung"; edgeId: string };

export interface FloorplanCable {
  id: string;
  /** Course on the sheet, paper mm. */
  punkteMm: { x: number; y: number }[];
  verlegung: KabelVerlegung;
  /** Kanal and Bühne: height above the floor in metres; undefined = the standard. */
  hoeheM?: number;
  von?: KabelEnde;
  nach?: KabelEnde;
  bezug?: KabelBezug;
  /** Only without a Bezug: its own type and number. */
  typ?: string;
  nummer?: string;
  /** Extra by hand in metres (loop, spare in the cabinet). */
  zuschlagM?: number;
}

/** A cable duct or a cable tray drawn once; cables snap to it and run along. */
export interface FloorplanTrasse {
  id: string;
  art: "kanal" | "buehne";
  punkteMm: { x: number; y: number }[];
  /** Height above the floor in metres; undefined = the standard of its kind. */
  hoeheM?: number;
  /** Real width in mm, for the caption. */
  breiteMm?: number;
  label?: string;
}

/** Project-wide extras on every measured cable (Jean-Luc, 13.12.2026: 10 % and 2 m per end
 *  at a board, rack or patch panel) and where a cable in the wall runs. */
export interface KabelEinstellungen {
  zuschlagProzent: number;
  /** Metres added per end at a Verteiler, rack or patch panel. */
  zuschlagEndeM: number;
  /** Upper installation zone: distance below the ceiling, metres (DIN 18015-3: 0.15–0.45). */
  zoneAbstandM: number;
  /** Thickness of a floor slab in metres: what a cable climbs between two storeys on top of
   *  the room height. Missing in older projects = 0.3. */
  deckeM?: number;
}
export const DEFAULT_KABEL_EINSTELLUNGEN: KabelEinstellungen = { zuschlagProzent: 10, zuschlagEndeM: 2, zoneAbstandM: 0.3, deckeM: 0.3 };

/** How the Wi-Fi heatmap is drawn on a plan. */
export interface FloorplanHeatmap {
  visible: boolean;
  /** Which band the picture shows. One at a time: two overlaid heatmaps read as neither. */
  band: WifiBand;
  /** Path-loss exponent. 2.0 is free space, 2.6 a normal office, 3.2 a subdivided or
   *  cluttered building. The single biggest lever on the result after the walls. */
  pathLossExponent: number;
  /** Fill opacity over the architect's drawing. */
  opacity: number;
  /** Grid pitch in paper mm. Smaller is smoother and slower. */
  gridMm: number;
  /** Draw the -67 dBm line (the usual VoIP / roaming floor) as a contour. */
  showThresholdLine?: boolean;
}

export const DEFAULT_HEATMAP: FloorplanHeatmap = {
  visible: false,
  band: "5",
  pathLossExponent: 2.6,
  opacity: 0.55,
  gridMm: 2.5,
  showThresholdLine: true,
};

/** How the loudspeaker level map is drawn on a plan (SPEC-lautsprecher-pegel.md). */
export interface FloorplanSplMap {
  visible: boolean;
  /** What the picture shows: the weighted level of pink noise — A for speech and limits, C
   *  for music, where the bass counts as it is heard — or one octave band. One at a time,
   *  like the Wi-Fi heatmap's band. */
  quantity: "A" | "C" | SpeakerBandHz;
  /** Listening plane above the floor, metres: 1.2 seated, 1.7 standing. */
  earHeightM: number;
  /** Fill opacity over the architect's drawing. */
  opacity: number;
  /** Grid pitch in paper mm. Smaller is smoother and slower. */
  gridMm: number;
  /** Add the loudspeakers with the phase of their path lengths instead of as energy: the
   *  map then shows where loudspeakers on the same signal reinforce and cancel each other.
   *  Undefined counts as off — the energy sum, as EASE Focus draws it. */
  coherent?: boolean;
  /** With `coherent`: average the phase over a third-octave instead of the octave — the
   *  sharper picture a subwoofer set-up is judged by. */
  narrow?: boolean;
  /** With `coherent`: the walls mirror the loudspeakers in the bands up to 250 Hz. */
  reflectWalls?: boolean;
  /** With `coherent`: the floor mirrors the loudspeakers in the bands up to 250 Hz. */
  reflectFloor?: boolean;
  /** With `coherent`: the ceiling mirrors the loudspeakers in the bands up to 250 Hz. */
  reflectCeiling?: boolean;
  /** With `coherent`: sum the loudspeakers of a rectangular room over its modes in the low
   *  bands (src/roomModes.ts). */
  modes?: boolean;
  /** Background noise in the room, dB(A) — what speech has to stand above (STI). */
  noiseDbA?: number;
  /** The room's reverberant field on top of the direct sound. Kept while switched off, so
   *  the figures typed for a room survive a look at the direct sound alone. */
  room?: { enabled: boolean; rt60S: number; volumeM3: number };
  /** Draw every loudspeaker at the highest level its data allows instead of at its tap. */
  atMax?: boolean;
  /** Outline every loudspeaker's cone (−6 dB at 2 kHz) on the plan. Undefined counts as on.
   *  The cone itself is the loudspeaker's data and not a setting. */
  coverage?: boolean;
  /** The air in the room. Undefined = 20 °C and 60 % humidity, the air EASE Focus assumes. */
  air?: { celsius: number; humidityPercent: number };
}

export const DEFAULT_SPL_MAP: FloorplanSplMap = {
  visible: false,
  quantity: "A",
  earHeightM: 1.2,
  opacity: 0.55,
  gridMm: 2.5,
};

/** Mounting height assumed for a loudspeaker nobody has given one: a ceiling speaker in an
 *  ordinary room, a box above head height. */
export const DEFAULT_SPEAKER_HEIGHT_M = { down: 3, horizontal: 2.5 } as const;

/** What a Simulationsplan shows and where its section is cut. */
export interface FloorplanSimulation {
  /** "plan" = the level map on the listening plane, seen from above; "section" = the level
   *  in the vertical plane through the section line. */
  view: "plan" | "section";
  /** The section line on the sheet, in paper mm, from its left end as the section is
   *  drawn to its right. Undefined = a default through the loudspeakers. */
  sectionLineMm?: [{ x: number; y: number }, { x: number; y: number }];
  /** Floor to ceiling, metres — the height of the section. Undefined = a little above the
   *  highest loudspeaker. */
  roomHeightM?: number;
  /** Saved arrangements of the loudspeakers, to jump between and compare. */
  snapshots?: FloorplanSimulationSnapshot[];
}

/** One saved arrangement: where every loudspeaker stood, which way it pointed and how it
 *  was mounted. Applying it puts them back there — on the floorplan too, because there is
 *  only one place a loudspeaker is. */
export interface FloorplanSimulationSnapshot {
  id: string;
  name: string;
  /** By symbol id. A loudspeaker added after the snapshot was taken is left alone by it. */
  speakers: Record<string, { positionMm: { x: number; y: number }; rotationDeg?: number; speaker?: FloorplanSpeakerMount }>;
}

/** An area the level map's figures are taken over: where people actually sit or stand. */
export interface FloorplanListeningArea {
  id: string;
  /** Outline in paper mm; a rectangle is four points. */
  pointsMm: { x: number; y: number }[];
  /** Free text, e.g. "Gastraum". */
  name?: string;
  /** A rising floor — a grandstand, a raked auditorium: `fromM` above the room's floor
   *  where the outline begins along `directionDeg` (degrees clockwise on the sheet, 0 = to
   *  the right), `toM` where it ends. Undefined = flat on the room's floor. */
  slope?: { fromM: number; toM: number; directionDeg: number };
  /** The level this area is planned for, in the quantity the map shows. The figures say
   *  how far the mean is from it. */
  targetDb?: number;
}

/** A measuring point on a Simulationsplan: a seat whose level in every octave band is
 *  reported — the frequency response of the system at that seat. */
export interface FloorplanSplProbe {
  id: string;
  positionMm: { x: number; y: number };
  /** Free text, e.g. "FOH". */
  name?: string;
}

/** RSSI bands a heatmap is coloured by, strongest first. The -67 dBm step is the one
 *  installations are actually signed off against. */
export const RSSI_STEPS: { minDbm: number; color: string; label: string }[] = [
  { minDbm: -50, color: "#15803d", label: "≥ -50 dBm" },
  { minDbm: -60, color: "#65a30d", label: "-50 … -60" },
  { minDbm: -67, color: "#eab308", label: "-60 … -67" },
  { minDbm: -75, color: "#f97316", label: "-67 … -75" },
  { minDbm: -85, color: "#dc2626", label: "-75 … -85" },
  { minDbm: -Infinity, color: "#7f1d1d", label: "< -85 dBm" },
];

/** The four operational levels of EN 62676-4 (DORI) and, with them, how much of the
 *  picture a person has to fill before that level is actually reachable. */
export type DoriLevel = "detect" | "observe" | "recognise" | "identify";

export const DORI_LEVELS: DoriLevel[] = ["detect", "observe", "recognise", "identify"];

/** Required pixel density per DORI level, in pixels per metre of scene width. These are
 *  the figures the standard fixes; they are what turns a lens angle into a range. */
export const DORI_PX_PER_M: Record<DoriLevel, number> = {
  detect: 25,
  observe: 62.5,
  recognise: 125,
  identify: 250,
};

/**
 * What a camera's optics are, so its range on the plan follows from the lens instead of
 * being typed in. A camera does not have "a range" — it has a resolution spread over an
 * angle, and the useful distance is wherever the picture still carries enough pixels per
 * metre for the job. Widen the lens and the reach drops; add megapixels and it grows.
 *
 * The horizontal pixel count is derived from megapixels and the aspect ratio rather than
 * asked for separately, because the datasheet leads with megapixels. That derivation is
 * approximate by a few percent (a "4 MP" sensor is 2560 px wide, the formula says 2667),
 * which is well inside lens and mounting tolerance.
 */
export interface CoverageOptics {
  /** Sensor resolution in megapixels, as the datasheet states it. */
  megapixels: number;
  /** Sensor aspect ratio as width ÷ height. Undefined counts as 16:9. */
  aspectRatio?: number;
  /** The level the drawn range should still reach. */
  dori: DoriLevel;
}

/**
 * A detection or surveillance area drawn on the plan: what a camera sees, what a motion
 * detector reaches. Unlike a symbol, this is measured in the building — the range is
 * metres on site, converted to paper mm through the page's drawing scale, so a 12 m PIR
 * stays 12 m when the plan is re-scaled from 1:100 to 1:50.
 *
 * Anchored to a symbol (`symbolId`), the area follows the device as it is dragged and
 * turns with it, which is what a camera being aimed on the plan should do. Standalone
 * areas carry their own `positionMm` and are the way to document a requirement before a
 * device is chosen.
 */
export interface FloorplanCoverage {
  id: string;
  /** The symbol this area belongs to. Set → the symbol's position is the apex and the
   *  symbol's rotation is added to `rotationDeg`, so aiming the device aims the area.
   *  A dangling id (symbol deleted) falls back to `positionMm`. */
  symbolId?: string;
  /** Symbol group this area is filed under, so it switches off with its layer — the
   *  detector plan and the camera plan come off one drawing. Undefined = always shown. */
  groupId?: string;
  shape: CoverageShape;
  /** Apex ("sector"), center ("circle") or the middle of the near edge ("rect") on the
   *  sheet, in paper mm. Ignored while `symbolId` resolves to a symbol. */
  positionMm: { x: number; y: number };
  /** Reach in metres on site: a sector's and a rect's depth, a circle's radius. This is
   *  the number off the datasheet ("12 m / 90°"). Ignored while `optics` is set — a
   *  camera's reach is computed from its lens, not typed. */
  rangeM: number;
  /** Camera optics. Set → the range is computed from megapixels, the opening angle and
   *  the DORI level, and `rangeM` is no longer read. This is what makes a generic camera
   *  usable: set the angle and the megapixels, and the area follows. */
  optics?: CoverageOptics;
  /** Opening angle in degrees for "sector" — a PIR's 90°, a lens's horizontal field of
   *  view. 360 covers the full circle. Ignored by the other shapes. */
  apertureDeg?: number;
  /** Width in metres for "rect" — how wide the corridor is. Ignored by the other shapes. */
  widthM?: number;
  /** Direction the area faces, in degrees clockwise, 0 = to the right of the sheet. On an
   *  anchored area this is an offset on top of the symbol's own rotation, so a lens
   *  mounted off-axis can still be drawn true. */
  rotationDeg?: number;
  /** Where the area's middle lies from its anchor, in metres on site, turned with the
   *  area. A ceiling microphone covers seats that are not under it; this is how far off.
   *  Read by "box" only. */
  offsetM?: { x: number; y: number };
  /** A ceiling microphone's area: adds the mounting height and the reach that follows
   *  from it. Only on "box". */
  mic?: CoverageMic;
  /** Fill color, #rrggbb. Undefined = the group's color, else the default coverage blue. */
  color?: string;
  /** Fill opacity, 0–1. Overlapping areas have to stay readable, so this is well below 1
   *  by default. */
  opacity?: number;
  /** Draw the boundary line as well as the fill. Undefined counts as on — the edge is
   *  where the detector stops, and that is the line being documented. */
  showOutline?: boolean;
  /** Caption drawn at the area's far edge. On an area anchored to a symbol this is
   *  normally NOT set: the caption is read from the device, so renumbering the camera
   *  renumbers what is written in front of it. Set together with `ownLabel` when the
   *  planner writes their own text ("Zufahrt Nord"), and on a free-standing area. */
  label?: string;
  /** The caption above is the planner's own words, not the device's number. Without it an
   *  anchored area follows its symbol. */
  ownLabel?: boolean;
  /** A locked area ignores drag and resize on the sheet, the way a locked cover does. */
  locked?: boolean;
  /** Hidden on its own, independent of its group's layer. */
  hidden?: boolean;
}

/** One row of a drawing block's revision table — the "Index" history every issued plan
 *  carries (A · 04.09.26 · Loudspeaker layout ground floor · SP · JL). */
export interface FloorplanRevision {
  /** Revision index, e.g. "A", "B" or "01". */
  index: string;
  date: string;
  /** What changed in this issue. */
  description: string;
  /** Drawn by (initials). */
  author?: string;
  /** Checked by (initials). */
  checkedBy?: string;
}

/** A label/value pair in the drawing block's field grid, e.g. "Project" / "Cafe & Bar
 *  Celona". Values may carry `{{token}}` placeholders (see FLOORPLAN_TOKENS) that resolve
 *  from the project title block and the page — so one block layout serves every sheet. */
export interface FloorplanDrawingField {
  id: string;
  label: string;
  value: string;
  /** Span both columns of the field grid (for long values such as a client address). */
  wide?: boolean;
}

/** The "Plankopf" — the drawing's identity block: revision table, disclaimer, drawing
 *  title, project fields, logo and north arrow. Unlike the fixed project title block it
 *  is a movable, per-page object the planner edits on the sheet, and MCP tools fill it
 *  in when a plan is generated. */
export interface FloorplanDrawingBlock {
  visible: boolean;
  /** Top-left corner on the sheet, in paper mm. */
  positionMm: { x: number; y: number };
  widthMm: number;
  /** Big drawing title, e.g. "Erdgeschoss" / "Ground floor". Tokens allowed. */
  title: string;
  /** Line under the title, e.g. "Loudspeaker layout — bar area". Tokens allowed. */
  subtitle?: string;
  fields: FloorplanDrawingField[];
  revisions: FloorplanRevision[];
  /** Column headers of the revision table, in order: index, date, description, author, checked. */
  revisionHeaders: [string, string, string, string, string];
  /** Small-print block above the title (e.g. "All dimensions to be verified on site…"). */
  disclaimer?: string;
  /** Show the project title block's logo in the block's footer. */
  showLogo: boolean;
  showNorthArrow: boolean;
  /** Clockwise rotation of the north arrow in degrees; 0 points up the sheet. */
  northRotationDeg: number;
  /** Stretch the block below its content, in paper mm; the title band takes the extra
   *  room. Lets the block cover the architect's title block exactly. */
  minHeightMm?: number;
}

/** A dimension line drawn onto the plan: two points and the distance between them. Only
 *  the points are kept — the figure is worked out from the page's scale whenever the line
 *  is drawn, so it cannot go stale when the scale is corrected. */
export interface FloorplanDimension {
  id: string;
  /** Both ends on the sheet, in paper mm. */
  fromMm: { x: number; y: number };
  toMm: { x: number; y: number };
}

/** Free text placed on the plan — installation notes, cable-route remarks, anything the
 *  fitter should read next to the symbol it concerns. */
export interface FloorplanNote {
  id: string;
  /** Top-left corner on the sheet, in paper mm. */
  positionMm: { x: number; y: number };
  /** Wrap width in paper mm. */
  widthMm: number;
  text: string;
  /** Cap height in paper mm. */
  fontSizeMm: number;
  color?: string;
  /** Draw a white box with a hairline border behind the text so it reads over linework. */
  boxed?: boolean;
}

/** Placeholders a drawing block field may use. `titleBlock.*` are the project title
 *  block's fields; the rest come from the page. */
export const FLOORPLAN_TOKENS = [
  "showName", "venue", "designer", "engineer", "date", "drawingTitle", "company", "revision",
  "scale", "sheetSize", "pageLabel", "projectName",
  "companyName", "companyAddress", "companyContact",
] as const;
export type FloorplanToken = (typeof FLOORPLAN_TOKENS)[number];

/** A scaled plan drawing: an architect's drawing as underlay, device symbols placed on
 *  it, a generated legend, and the project title block. */
/** Throw distance against image diagonal for one aspect ratio, as the manufacturer
 *  publishes it: distance in cm = a · diagonal in inches + b, once at the wide end of the
 *  zoom and once at the tele end. This is the form Epson's own throw distance simulator
 *  computes with, so the figures here agree with it to the centimetre. */
export interface ProjectionFormat {
  /** "16:10", "16:9", "4:3" … */
  ratio: string;
  wide: [a: number, b: number];
  tele: [a: number, b: number];
  /** Smallest and largest diagonal in inches the lens can focus. */
  sizeMin: number;
  sizeMax: number;
}

/** How far the lens can move the picture off its axis, in percent of the picture's height
 *  (v) and width (h). The two do not add up: with the picture fully to one side only
 *  `hv` is left vertically, and it tapers linearly in between. All zero = no lens shift. */
export interface ProjectionShiftRange {
  vMin: number;
  vMax: number;
  hMin: number;
  hMax: number;
  hvMin: number;
  hvMax: number;
}

/** What a projector's lens can do. Either `formats` (manufacturer data) or a plain throw
 *  ratio range (distance ÷ picture width) typed off a datasheet. */
export interface ProjectionOptics {
  formats?: ProjectionFormat[];
  throwMin?: number;
  throwMax?: number;
  shift?: ProjectionShiftRange;
  /** Light output in lumens. */
  lumens?: number;
  /** Native vertical pixel count of the projector's panel (1200 for WUXGA). Decides the
   *  farthest seat for detail work unless the planner types another count. */
  pixelsV?: number;
}

/** Settings of a projection's section view. The section is computed from the heights the
 *  projection already carries; this only adds the room and the person measured against it. */
export interface ProjectionSection {
  /** Floor to ceiling, metres. Undefined = no ceiling drawn or checked. */
  roomHeightM?: number;
  /** Height of the person tested against the beam. Undefined = 1.80 m, standing. */
  personHeightM?: number;
  /** Put the section on the sheet as a box (and so into the PDF). */
  show?: boolean;
  /** Top-left corner and width of that box, paper mm. */
  positionMm?: { x: number; y: number };
  widthMm?: number;
  /** The architect's own section as the background. Set → beam and person are laid over
   *  it instead of the generated drawing. */
  underlay?: ProjectionSectionUnderlay;
}

/** A section drawing placed under the computed one. Two points on its floor line — below
 *  the picture and below the lens — fix where it is and how large: the distance between
 *  them is the throw distance, which the plan already knows. */
export interface ProjectionSectionUnderlay {
  /** Raster data URL. */
  src: string;
  widthPx: number;
  heightPx: number;
  name?: string;
  floorAtPicturePx?: { x: number; y: number };
  floorAtProjectorPx?: { x: number; y: number };
}

/** The audience area of a projection on the sheet: a rectangle where people sit. */
export interface ProjectionAudience {
  /** Middle of the rectangle, paper mm. */
  centerMm: { x: number; y: number };
  /** Across the viewing direction and along it, metres on site. */
  widthM: number;
  depthM: number;
  /** Direction of its depth axis, degrees clockwise, 0 = to the right of the sheet. Equal
   *  to the picture's `screenRotationDeg` when the rows are parallel to the picture. */
  rotationDeg: number;
}

/** What the contrast of a picture in a lit room is estimated from (AVIXA ISCR). */
export interface ProjectionLight {
  /** Room light falling on the picture, lux. Undefined = not stated, nothing is estimated. */
  ambientLux?: number;
  /** Contrast the device reaches within one picture. Undefined = an assumed 300:1 for a
   *  projector, 1000:1 for a display. */
  nativeContrast?: number;
  /** Display only: luminance in cd/m². */
  nits?: number;
  /** Display only: share of the room light its front throws back, percent. Undefined = 5. */
  reflectancePct?: number;
  /** What the room is for — picks the rating scale (Epson's Brightness & Contrast guide).
   *  Undefined = meeting room. */
  application?: "meeting" | "classroom" | "hall" | "living" | "theatre";
}

/** Viewing task after AVIXA DISCAS: basic decision making (presentations, meetings) or
 *  analytical (detail work). */
export interface ProjectionViewing {
  task: "bdm" | "adm";
  /** BDM: height of the smallest character that must be read, percent of the picture
   *  height. Undefined = 3 %. */
  elementPct?: number;
  /** ADM: vertical pixel count of the picture. */
  pixelsV?: number;
  /** Eyes above the floor, metres. Undefined = 1.20 m, seated. */
  eyeHeightM?: number;
  /** False = the audience area is drawn as a frame only, without its heatmap. */
  heatmap?: boolean;
  /** False = the dash-dotted outline of the recommended viewing area is left off the sheet
   *  and the export. The recommendation is still computed and reported in the panel. */
  outline?: boolean;
}

/**
 * A projector and its picture on the plan. The picture is the fixed point — it hangs on a
 * wall — and the projector symbol is what gets moved: the throw distance is simply how
 * far the symbol sits in front of the picture, and zoom and lens shift follow from that.
 *
 * The optics are stored with the projection rather than looked up, so a drawing computes
 * the same on a machine without the manufacturer data and does not change under the
 * planner when that data is refreshed.
 */
export interface FloorplanProjection {
  id: string;
  /** The projector symbol. Its position is the lens. For a display: the display's own
   *  symbol, whose position is the middle of the picture. */
  symbolId: string;
  /** "display": the picture is a screen hanging where its symbol stands and facing the
   *  way that is turned — no projector, no throw. `screenCenterMm` and
   *  `screenRotationDeg` are then not read; see `resolveProjection`. Undefined = projector. */
  kind?: "display";
  /** Model and lens as picked, for the caption and to re-select them in the editor. */
  model?: string;
  lens?: string;
  optics: ProjectionOptics;
  /** Picture aspect ratio, "16:10". */
  aspect: string;
  /** The projection surface in metres. The picture is the largest `aspect` rectangle
   *  that fits it — identical to the surface unless both sides were pinned. */
  widthM: number;
  heightM: number;
  /** Pinned sides keep their value when the aspect ratio changes. */
  lockWidth?: boolean;
  lockHeight?: boolean;
  /** Middle of the surface on the sheet, paper mm. */
  screenCenterMm: { x: number; y: number };
  /** Direction the surface faces (towards the projector), degrees clockwise, 0 = to the
   *  right of the sheet. */
  screenRotationDeg: number;
  /** Lower edge of the picture and lens above the floor, metres. Both set → vertical
   *  shift is checked as well. */
  screenBottomM?: number;
  lensHeightM?: number;
  /** Screen gain, default 1. */
  screenGain?: number;
  /** The vertical section through lens and picture: who stands in the beam, and where. */
  section?: ProjectionSection;
  /** Where the audience sits, tested against AVIXA's viewing distances. */
  audience?: ProjectionAudience;
  /** What the picture is used for — decides how far away it can still be read. */
  viewing?: ProjectionViewing;
  /** Room light and what the device does against it, for the contrast estimate. */
  light?: ProjectionLight;
  /** Symbol group this is filed under, so it switches off with its layer. */
  groupId?: string;
  hidden?: boolean;
}

export interface FloorplanPage {
  id: string;
  label: string;
  type: "floorplan";
  paperId: string;
  orientation: "landscape" | "portrait";
  customWidthIn?: number;
  customHeightIn?: number;
  /** Drawing scale denominator — 50 means 1:50, so 1 mm on paper is 50 mm in the building. */
  scaleDenominator: number;
  underlay?: FloorplanUnderlay;
  groups: FloorplanSymbolGroup[];
  symbols: FloorplanSymbol[];
  legend: FloorplanLegendBox;
  /** The movable drawing block (Plankopf). */
  drawingBlock: FloorplanDrawingBlock;
  /** Free text notes on the plan. */
  notes: FloorplanNote[];
  /** White covers over parts of the underlay. */
  masks: FloorplanMask[];
  /** Detection and surveillance areas — what the cameras see, what the detectors reach.
   *  Drawn under the symbols so a device never disappears behind its own area. */
  coverages: FloorplanCoverage[];
  /** Take every coverage area off this plan at once — screen, sheet and export. The areas
   *  stay in the project: this is the switch for the sheet that goes to the electrician,
   *  who is looking for mounting points, not for fields of view. */
  hideCoverages?: boolean;
  /** How far R / Shift+R and the ⟲ ⟳ buttons turn a symbol, in degrees (1–100).
   *  Undefined = DEFAULT_ROTATE_STEP_DEG. Kept per plan: a plan of cameras on a skewed
   *  building wants other steps than a ceiling grid of speakers. */
  rotateStepDeg?: number;
  /** Execution plan: everything that only serves planning comes off this plan — cones,
   *  audience areas and their heatmaps, the Wi-Fi heatmap, coverage areas and the colour
   *  keys that explain them. What gets built stays: symbols, pictures, walls. One plan,
   *  two prints: the planning plan for the customer, the execution plan for the fitter. */
  hidePlanning?: boolean;
  /** Take the circuit tags ("-1F3") next to the symbols off this plan — screen and PDF. */
  hideStromkreise?: boolean;
  /** Draw a ring in the circuit's colour around every symbol; symbols without a circuit get
   *  a grey dashed one. A view for checking the assignment, also in the PDF. */
  stromkreisFarben?: boolean;
  /** Walls with their build-up and thickness. They document the building and they are
   *  what the Wi-Fi heatmap attenuates through. */
  walls: FloorplanWall[];
  /** Beams and trusses. Undefined counts as none. */
  structures?: FloorplanStructure[];
  /** Cables drawn on the plan. Undefined counts as none. */
  cables?: FloorplanCable[];
  /** Cable ducts and trays the cables run along. Undefined counts as none. */
  trassen?: FloorplanTrasse[];
  /** Clear room height in metres — the vertical share of every cable is measured from it. */
  deckenhoeheM?: number;
  /** Take cables, ducts and trays off this plan — screen and PDF. */
  hideCables?: boolean;
  /** Rooms of the plan (SPEC-raeume.md): read off the architect's drawing or drawn by hand. */
  rooms?: FloorplanRoom[];
  /** Rooms are not drawn on the sheet. */
  hideRooms?: boolean;
  /** The layer of the plan's source the room outlines are taken from, when chosen by hand. */
  raumWandEbene?: string;
  /** Rooms are drawn into the PDF too. Off by default: the architect has labelled them already. */
  roomsInPdf?: boolean;
  /** The storey this plan shows: 0 = ground floor, 1 = first floor, −1 = basement. Undefined =
   *  the plan takes no part in riser points. Several plans may show the same storey. */
  geschoss?: number;
  /** Riser points standing on this plan; the same id on another plan is the same point. */
  steigepunkte?: FloorplanSteigepunkt[];
  /** Dimension lines kept from the measuring tool. Undefined counts as none. */
  dimensions?: FloorplanDimension[];
  /** Projectors with their picture: throw distance, zoom and lens shift worked out on the
   *  plan. Undefined counts as none — plans from before this existed need no migration. */
  projections?: FloorplanProjection[];
  /** Wi-Fi heatmap settings. Undefined counts as DEFAULT_HEATMAP (off). */
  heatmap?: FloorplanHeatmap;
  /** Level map of the loudspeakers. Undefined counts as DEFAULT_SPL_MAP (off). */
  splMap?: FloorplanSplMap;
  /** Listening areas the level map is evaluated in. Undefined counts as none. */
  listeningAreas?: FloorplanListeningArea[];
  /** Measuring points of the level map. Undefined counts as none. */
  splProbes?: FloorplanSplProbe[];
  /** Set → this page is a Simulationsplan of the floorplan with that id
   *  (SPEC-lautsprecher-pegel.md). It keeps nothing of the building itself: sheet, scale,
   *  underlay, walls and the loudspeakers are read from that floorplan every time it is
   *  drawn (src/simulationPlan.ts). What it stores is its own: name, map settings,
   *  listening areas, the section, legend and drawing block. */
  simulationOf?: string;
  /** A Simulationsplan's view and section. Undefined counts as the top view. */
  simulation?: FloorplanSimulation;
  /** Show the fixed project title block in the sheet corner as well. Off by default on
   *  floorplans — the drawing block carries the same information and can be moved. */
  showTitleBlock: boolean;
  /** Symbol diameter in paper mm — constant size, independent of the drawing scale. */
  symbolSizeMm: number;
  /** Label font size in paper mm (cap height), drawn next to each symbol. */
  labelSizeMm: number;
  /** How a symbol's label is composed from its fields: {{line}}, {{n}}, {{group}},
   *  {{device}}. Default "{{line}}.{{n}}" — a symbol without a line drops the dot. */
  labelTemplate?: string;
  /** Amplifier lines: number ↔ amplifier channel binding and operating mode. Lines that
   *  only exist as a lineNo on symbols are implied; entries here add the wiring. */
  lines?: FloorplanLine[];
}

/** How a symbol group numbers its symbols — see FloorplanSymbolGroup.numbering. */
export type FloorplanNumbering = "sequence" | "line";

/** What a plan documented before v50, when a plan had exactly one kind. Gone from the page
 *  (SPEC-plan-gewerke.md); still understood where it comes in from outside — Claude's
 *  create/update_floorplan, and old files on their way through the migration — as a preset
 *  for headings, numbering and the heatmap. */
export type FloorplanKind = "generic" | "loudspeaker" | "wifi";
export const FLOORPLAN_KINDS: FloorplanKind[] = ["generic", "loudspeaker", "wifi"];

export const DEFAULT_FLOORPLAN_SCALE = 50;
export const DEFAULT_FLOORPLAN_SYMBOL_SIZE_MM = 6;
export const DEFAULT_FLOORPLAN_LABEL_SIZE_MM = 3.5;
export const DEFAULT_FLOORPLAN_NOTE_FONT_MM = 2.8;
export const DEFAULT_FLOORPLAN_NOTE_WIDTH_MM = 60;

// ── FACE: Verteiler (SPEC-verteilerplan.md) ─────────────────────────────────────────────
// The Verteilerdokumentation of a distribution board: generated from this data, adjusted
// by hand through `layout` and `notizen`. Kennzeichen without a hand-set value are derived
// (src/verteiler/model.ts), never stored, so the plan always numbers in panel order.

export type VerteilerLeiter = "L1" | "L2" | "L3" | "N" | "PE";
export type VerteilerPole = "1P" | "1P+N" | "2P" | "3P" | "3P+N" | "4P";
export type VerteilerElementArt =
  | "sicherung" | "ls" | "fi" | "fils" | "sls" | "hauptschalter" | "spd" | "zaehler"
  | "schuetz" | "aktor" | "schalter" | "stromstoss" | "zeitschalter" | "netzteil" | "sonstiges";
/** How far a value is certain: read off (A), plausibly derived (P), open (?). */
export type VerteilerStufe = "A" | "P" | "?";

export interface VerteilerLeitung {
  typ?: string;                       // "NYM-J"
  adern?: number;                     // 3
  querschnittMm2?: number;            // 1.5
  laengeM?: number;
  nummer?: string;
  /** Reference method of DIN VDE 0298-4 for the ampacity hint; empty = the board's default. */
  verlegeart?: Verlegeart;
}

/** Reference installation methods of DIN VDE 0298-4: A1/A2 in insulated walls, B1/B2 in
 *  conduit and trunking, C in or on walls, E in free air (cable tray). */
export type Verlegeart = "A1" | "A2" | "B1" | "B2" | "C" | "E";
export const VERLEGEARTEN: Verlegeart[] = ["A1", "A2", "B1", "B2", "C", "E"];

/** Limits of the planning hints (SPEC-verteiler-hinweise.md); a missing value = the default. */
export interface VerteilerHinweisWerte {
  spannungsfallProzent?: number;
  lsJeFi?: number;
  verlegeart?: Verlegeart;
  /** Rules switched off for this board. */
  aus?: string[];
}

export interface VerteilerKlemme {
  /** As printed on the terminal strip ("24"); empty for N and PE without a number. */
  nr: string;
  leiter: VerteilerLeiter;
  /** Core colour as the plan writes it ("br", "sw", "gr", "bl", "gnge"). */
  farbe?: string;
}

export interface VerteilerAbgang {
  id: string;
  /** Where the cable goes ("Herren WC") — written along the cable. */
  ziel: string;
  /** "-X3" */
  klemmleiste?: string;
  klemmen: VerteilerKlemme[];
  leitung?: VerteilerLeitung;
  stufe?: VerteilerStufe;
  /** Terminal templates chosen by hand, left to right, instead of the rule of
   *  src/verteiler/klemmenAusAbgaengen.ts. Kept when the Abgang changes. */
  klemmenWahl?: string[];
  /** Load current typed by hand, for the voltage drop; empty = derived (rated current of the
   *  breaker, or the devices of the schematic that hang on it). */
  betriebsstromA?: number;
}

export interface VerteilerAktorKanal {
  nr: string;
  bezeichnung?: string;
  abgaenge: VerteilerAbgang[];
  /** KNX group address, documentation only. */
  ga?: string;
}

export interface VerteilerElement {
  id: string;
  /** "einspeisung" or the id of the element feeding this one. */
  parentId: string;
  art: VerteilerElementArt;
  system?: "knx" | "shelly" | "sonstiges";
  /** Set by hand ("-F1.3"); empty = derived. A hand-set Kennzeichen is never renumbered. */
  kennzeichen?: string;
  bezeichnung?: string;
  pole: VerteilerPole;
  /** For a single-phase element; empty = derived (inherited or cyclic). */
  phase?: "L1" | "L2" | "L3";
  kennwerte: {
    charakteristik?: "B" | "C" | "D" | "K" | "Z" | "E" | "gL" | "gG";
    nennstromA?: number;
    differenzstromMa?: number;
    fiTyp?: "A" | "F" | "B" | "B+" | "AC";
    text?: string;
  };
  kanaele?: VerteilerAktorKanal[];
  abgaenge: VerteilerAbgang[];
  /** Device template (REG device with its terminal layout), SPEC-verteilerplan.md. */
  templateId?: string;
  hersteller?: string;
  artikel?: string;
  teBreite?: number;
  stufe?: VerteilerStufe;
  /** Where it came from (a stromlaufplan.de node, a photo survey). */
  externalId?: string;
}

export interface VerteilerEinspeisung {
  netzform: "TN-S" | "TN-C-S" | "TN-C" | "TT";
  leiter: "L1L2L3NPE" | "L1L2L3PEN" | "L1NPE";
  zuleitung?: VerteilerLeitung;
  /** Free text: "3×35 A gL in HV". */
  vorsicherung?: string;
}

export interface KnxLinie {
  id: string;
  adresse: string;
  geraete: { id: string; art: "netzteil" | "ip-router" | "linienkoppler" | "sonstiges"; kennzeichen?: string; bezeichnung?: string; pa?: string }[];
}

export interface VerteilerNotiz {
  id: string;
  /** Sheet number, 1-based, counted without the cover sheet. */
  blatt: number;
  xMm: number;
  yMm: number;
  text: string;
  rahmen?: boolean;
}

/** Hand changes to the picture, kept as data so they survive every re-layout. */
export interface VerteilerLayoutOverrides {
  abstandVorMm?: Record<string, number>;
  umbruchVor?: string[];
  textVersatzMm?: Record<string, { x: number; y: number }>;
}

/** One DIN rail of the enclosure (SPEC-verteiler-aufbau.md): devices or terminal strips. */
export interface VerteilerReihe {
  /** Length in TE (module widths of 18 mm). */
  teLaenge: number;
  art: "geraete" | "klemmen";
  name?: string;
}

/** The Aufbauplan's own data: enclosure, rails, reserve, and the devices moved by hand.
 *  Everything else comes from the Verteilerplan; data flows one way. */
export interface VerteilerAufbau {
  /** "Hager Volta VA48N, 4 Reihen" */
  gehaeuse?: string;
  reihen: VerteilerReihe[];
  /** Free space asked for: per terminal strip in reserve terminals, on the device rails in TE. */
  reserveProzent: number;
  /** Devices placed by hand: rail index (0-based) and the device they stand before (none = at
   *  the end). Only the deviation from the automatic filling is stored. */
  platz: Record<string, { reihe: number; vor?: string }>;
}

export interface VerteilerPage {
  id: string;
  label: string;
  type: "verteiler";
  /** Title-block title. */
  titel: string;
  zeichnungsnummer?: string;
  erstelltVon?: string;
  genehmigtVon?: string;
  /** ISO date; empty = the newest revision's date, else the day of the export. */
  letzteAenderung?: string;
  /** The issues of the plan, oldest first (index, date, change, by, checked) — listed on the
   *  cover sheet, the newest index in every title block. */
  revisionen?: FloorplanRevision[];
  deckblatt: boolean;
  darstellung: "allpolig" | "einpolig";
  paperId: string;
  orientation: "landscape" | "portrait";
  einspeisung: VerteilerEinspeisung;
  /** Flat; the tree is parentId, the order of siblings is the order here. */
  elemente: VerteilerElement[];
  knxLinien: KnxLinie[];
  notizen: VerteilerNotiz[];
  layout: VerteilerLayoutOverrides;
  /** Enclosure and rails for the Aufbauplan; undefined = not set up (the plan proposes
   *  STANDARD_AUFBAU from src/verteiler/aufbau.ts). */
  aufbau?: VerteilerAufbau;
  /** Which lists follow the plan in the PDF (SPEC-verteiler-listen.md); a missing entry
   *  counts as on. The lists themselves are derived, nothing of them is stored. */
  listen?: { stromkreise?: boolean; klemmen?: boolean; kabel?: boolean; aktoren?: boolean };
  /** Limits of the planning hints; undefined = the defaults of src/verteiler/hinweise.ts. */
  hinweisWerte?: VerteilerHinweisWerte;
  /** Hints ticked off as "checked, meant this way": element or Abgang id → rules. */
  hinweiseAus?: Record<string, string[]>;
}

export type SchematicPage = RackElevationPage | PrintSheetPage | PatchPanelViewPage | FloorplanPage | VerteilerPage;

/** Per-bundle metadata. Membership is on each connection's `data.bundleId`; this holds
 *  the label, an optional user-dragged trunk override, and collapse state. */
export interface BundleMeta {
  id: string;
  label?: string;
  /** Optional trunk override polyline (absolute points); absent → trunk is auto-computed. */
  trunkWaypoints?: { x: number; y: number }[];
  collapsed?: boolean;
}

export interface SchematicFile {
  /** Source files behind the floorplan underlays, keyed by the underlay's sourceKey, so a
   *  project carries its plans' originals to another machine and can redraw them there
   *  (page switch, PDF layers, resolution). Written only into file saves — a cloud save has
   *  a 10 MB ceiling that one architect's PDF would blow on its own. */
  underlaySources?: Record<string, SerializedUnderlaySource>;
  version: number;
  name: string;
  nodes: SchematicNode[];
  edges: ConnectionEdge[];
  customTemplates?: DeviceTemplate[];
  /** Definitions of every non-built-in (community or user) signal, connector and device
   *  type the drawing uses (schema v44), so the file opens with the right labels and
   *  colours on a client that has never seen them. Registered as the document's own layer. */
  customTypes?: CustomTypeDefs;
  ownedGear?: OwnedGearItem[];
  /** Measured wall attenuation, overriding WALL_MATERIAL_DEFAULTS. Travels in the project
   *  file so a calibration done on one site is not retyped on the next. */
  wallMaterials?: Partial<Record<WallMaterial, WallMaterialSpec>>;
  signalColors?: Partial<Record<SignalType, string>>;
  signalLineStyles?: Partial<Record<SignalType, LineStyle>>;
  printPaperId?: string;
  printOrientation?: "landscape" | "portrait";
  printScale?: number;
  printCustomWidthIn?: number;
  printCustomHeightIn?: number;
  printOriginOffsetX?: number;
  printOriginOffsetY?: number;
  titleBlock?: TitleBlock;
  titleBlockLayout?: TitleBlockLayout;
  hiddenSignalTypes?: SignalType[];
  hiddenPinSignalTypes?: SignalType[];
  /** @deprecated Replaced in schema v27 by the {{deviceType}} auxiliary row. Kept on the file
   *  shape so the migration can honor the user's prior suppression intent. */
  hideDeviceTypes?: boolean;
  hideUnconnectedPorts?: boolean;
  showPortCounts?: boolean;
  templateHiddenSignals?: Record<string, SignalType[]>;
  templatePresets?: Record<string, TemplatePreset>;
  favoriteTemplates?: string[];
  // Report layout preferences (pack list PDF, etc.) keyed by report ID
  reportLayouts?: Record<string, unknown>;
  // Per-table hidden-column preferences keyed by table ID (e.g. "cableSchedule")
  reportHiddenColumns?: Record<string, string[]>;
  globalReportHeaderLayout?: TitleBlockLayout;
  globalReportFooterLayout?: TitleBlockLayout;
  /** @deprecated Use scrollConfig instead. Kept for backwards compatibility on import. */
  scrollBehavior?: "zoom" | "pan";
  /** Per-modifier scroll wheel action mapping (#19) */
  scrollConfig?: ScrollConfig;
  /** Cable naming scheme for cable schedule (#1) */
  cableNamingScheme?: "sequential" | "type-prefix";
  /** Show line jump arcs where connections cross (#18) */
  showLineJumps?: boolean;
  /** @deprecated Use showCableIdLabels instead. Kept for backwards compatibility. */
  showConnectionLabels?: boolean;
  /** Show cable ID labels at connection endpoints (#61) */
  showCableIdLabels?: boolean;
  /** Show custom labels on connections (#61) */
  showCustomLabels?: boolean;
  /** Show cable-length labels on connections (#100). Opt-in; off by default. */
  showCableLengthLabels?: boolean;
  /** Cable ID endpoint spacing in pixels (#61) */
  cableIdGap?: number;
  /** Cable ID midpoint offset along path in pixels (#61) */
  cableIdMidOffset?: number;
  /** Cable ID label display mode — at endpoints or midpoint (#61) */
  cableIdLabelMode?: "endpoint" | "midpoint";
  /** Global toggle: when true, all adapters default to hidden on schematic */
  hideAdapters?: boolean;
  /** When false, edges use simple orthogonal L-shapes instead of A* routing */
  autoRoute?: boolean;
  /** Edge interaction hitbox width in pixels (default 10, React Flow default is 20) */
  edgeHitboxSize?: number;
  /** User-preferred device category display order (#62) */
  categoryOrder?: string[];
  /** Show the owned-gear tab in the left library panel */
  showOwnedGearPane?: boolean;
  /** Active tab in the left library panel */
  libraryActiveTab?: "devices" | "owned";
  /** Print view title block. Absent = shown; written only as `false` (#388). */
  printTitleBlockEnabled?: boolean;
  /** Color key / signal legend for print view (#70) */
  colorKeyEnabled?: boolean;
  colorKeyCorner?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  colorKeyColumns?: number;
  colorKeyPage?: "first" | "last" | "all";
  colorKeyOverrides?: Partial<Record<SignalType, boolean>>;
  /** Rack elevation pages */
  pages?: SchematicPage[];
  /** Show connector-level face-plate detail in rack views (default off; advanced) */
  showFacePlateDetail?: boolean;
  /** Cable unit costs keyed by "cableType|signalType|cableLength" */
  cableCosts?: Record<string, number>;
  /** Connection bundles — each groups ≥2 connections that share one physical trunk.
   *  Membership lives on each connection's data.bundleId; this map holds per-bundle meta. */
  bundles?: Record<string, BundleMeta>;
  /** Force-case device/port/slot labels on write (normal = leave as-typed) */
  labelCase?: LabelCaseMode;
  /** Pairwise distances between top-level rooms; key is canonical pairKey("idA","idB"). */
  roomDistances?: Record<string, number>;
  /** Unit + slack settings for converting room distance → estimated cable length (#146). */
  distanceSettings?: DistanceSettings;
  /** Extras and installation zone for cables measured on floor plans. */
  kabelEinstellungen?: KabelEinstellungen;
  /** FACE: VLAN table and network settings (schema v54, SPEC-netzwerk-vlan.md). */
  netzwerk?: NetzwerkEinstellungen;
  /** ISO 4217 currency code for cost display in reports (#158). Defaults to "USD". */
  currency?: string;
  /** Left-drag canvas behavior — select box (default) or pan viewport */
  panMode?: PanMode;
  /** Show the direction arrow at the head of a stub label (e.g. "→ Projector") */
  stubLabelShowArrow?: boolean;
  /** Show the destination port name on stub labels (e.g. "→ Projector [HDMI In 1]") */
  stubLabelShowPort?: boolean;
  /** Show the destination room name on stub labels (e.g. "→ Projector (Room A)") */
  stubLabelShowRoom?: boolean;
  /** When to show "Pg N" on stub labels: always | only when ends are on different pages | never */
  stubLabelPageMode?: StubLabelPageMode;
  /** Render device labels using their shortName when available. Defaults false;
   *  user opt-in via Preferences. */
  useShortNames?: boolean;
  /** Wrap long device labels across two lines instead of truncating with ellipsis.
   *  New files default true; undefined on loaded files = legacy single-line truncate. */
  wrapDeviceLabels?: boolean;
  /** How a freshly drawn connection is rendered — a routed wire, or stubbed at both ends (#353) */
  defaultConnectionType?: DefaultConnectionType;
  /** Header background color stamped onto devices placed in THIS project (#354). Overrides
   *  the app-level preference; unset = fall back to it, then to the built-in surface color.
   *  Applies at placement only — devices already on the canvas keep their own colors. */
  defaultDeviceHeaderColor?: string;
  /** What both tags of a connection stubbed in THIS project start as (#377). Overrides the
   *  app-level preference; unset = fall back to it, then to "full". Applies when a
   *  connection is stubbed only — tags already on the canvas keep their own mode. */
  defaultStubLabelMode?: StubLabelMode;
  /** Project lifecycle status, surfaced in project metadata / file lists (#P2-007) */
  status?: ProjectStatus;
  /** The planning company's identity block, snapshotted from the editor setting. */
  companyProfile?: CompanyProfile;
}

export type ProjectStatus = "active" | "dormant" | "cancelled" | "pending";
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  dormant: "Dormant",
  cancelled: "Cancelled",
  pending: "Pending",
};

export type LabelCaseMode = "as-typed" | "uppercase" | "lowercase" | "capitalize";
export const DEFAULT_LABEL_CASE: LabelCaseMode = "as-typed";

export type PanMode = "select-first" | "pan-first";
export const DEFAULT_PAN_MODE: PanMode = "select-first";

/** Header colour a device gets when neither its template nor a preset specifies one.
 *  Written into node.data on placement, so it is visible and editable rather than an
 *  invisible render-time fallback. Existing nodes are left untouched. */
export const DEFAULT_HEADER_COLOR = "#ff4747";

export type StubLabelPageMode = "always" | "cross-page" | "never";
// Show the far-end port name (e.g. "[HDMI In 1]") on stub labels by default, at both
// ends of a stubbed connection — the destination device alone is often ambiguous when a
// device has several ports of the same signal type (issue #200). Still user-toggleable
// globally (Preferences) and per-stub (right-click → Show port).
export const DEFAULT_STUB_LABEL_SHOW_PORT = true;
export const DEFAULT_STUB_LABEL_SHOW_ROOM = true;
export const DEFAULT_STUB_LABEL_PAGE_MODE: StubLabelPageMode = "cross-page";
// The direction arrow says nothing the label text doesn't already say — where the other
// end is, is the destination name — and it eats width on a box that is already tight.
// Off by default (#350), still available globally (Preferences) and per-stub.
export const DEFAULT_STUB_LABEL_SHOW_ARROW = false;

/**
 * What a stub tag prints (#270). "full" is the destination description — device, and
 * optionally arrow, port, room and page. "cableId" is the cable ID and nothing else, for
 * users who want a plain cable tag at the port and no far-end information on the drawing.
 *
 * A string union rather than a boolean so further content modes (#297) slot in here
 * without another field or a migration.
 */
export type StubLabelMode = "full" | "cableId";
export const DEFAULT_STUB_LABEL_MODE: StubLabelMode = "full";

/** What a newly drawn connection becomes: a routed wire, or a pair of stub legs (#353). */
export type DefaultConnectionType = "wire" | "stub";
export const DEFAULT_CONNECTION_TYPE: DefaultConnectionType = "wire";

export interface DistanceSettings {
  unit: "m" | "ft";
  /** Additional slack as a percentage of the room-to-room distance (e.g. 15 = +15%). */
  slackPercent: number;
  /** Additional slack added after percent (same unit as distance). */
  slackFixed: number;
}

export const DEFAULT_DISTANCE_SETTINGS: DistanceSettings = {
  unit: "ft",
  slackPercent: 15,
  slackFixed: 0,
};

export type ScrollAction = "zoom" | "pan-x" | "pan-y";

export interface ScrollConfig {
  /** Scroll wheel with no modifier key */
  scroll: ScrollAction;
  /** Shift + scroll wheel */
  shiftScroll: ScrollAction;
  /** Ctrl + scroll wheel */
  ctrlScroll: ScrollAction;
  /** Zoom speed multiplier (default 1.0, range 0.25–3.0) */
  zoomSpeed: number;
  /** Pan speed multiplier (default 1.0, range 0.25–3.0) */
  panSpeed: number;
  /** Enable automatic trackpad detection (default true) */
  trackpadEnabled: boolean;
}

export const DEFAULT_SCROLL_CONFIG: ScrollConfig = {
  scroll: "zoom",
  shiftScroll: "pan-x",
  ctrlScroll: "pan-y",
  zoomSpeed: 1,
  panSpeed: 1,
  trackpadEnabled: true,
};

export const SIGNAL_COLORS: Record<BuiltinSignalType, string> = {
  sdi: "var(--color-sdi)",
  hdmi: "var(--color-hdmi)",
  ndi: "var(--color-ndi)",
  dante: "var(--color-dante)",
  avb: "var(--color-avb)",
  "analog-audio": "var(--color-analog-audio)",
  "speaker-level": "var(--color-speaker-level)",
  bluetooth: "var(--color-bluetooth)",
  aes: "var(--color-aes)",
  dmx: "var(--color-dmx)",
  madi: "var(--color-madi)",
  usb: "var(--color-usb)",
  ethernet: "var(--color-ethernet)",
  fiber: "var(--color-fiber)",
  displayport: "var(--color-displayport)",
  hdbaset: "var(--color-hdbaset)",
  srt: "var(--color-srt)",
  genlock: "var(--color-genlock)",
  gpio: "var(--color-gpio)",
  "contact-closure": "var(--color-contact-closure)",
  rs422: "var(--color-rs422)",
  rs485: "var(--color-rs485)",
  serial: "var(--color-serial)",
  thunderbolt: "var(--color-thunderbolt)",
  composite: "var(--color-composite)",
  "component-video": "var(--color-component-video)",
  "s-video": "var(--color-s-video)",
  vga: "var(--color-vga)",
  dvi: "var(--color-dvi)",
  power: "var(--color-power)",
  "power-l1": "var(--color-power-l1)",
  "power-l2": "var(--color-power-l2)",
  "power-l3": "var(--color-power-l3)",
  "power-neutral": "var(--color-power-neutral)",
  "power-ground": "var(--color-power-ground)",
  midi: "var(--color-midi)",
  tally: "var(--color-tally)",
  spdif: "var(--color-spdif)",
  adat: "var(--color-adat)",
  ultranet: "var(--color-ultranet)",
  aes50: "var(--color-aes50)",
  stageconnect: "var(--color-stageconnect)",
  wordclock: "var(--color-wordclock)",
  aes67: "var(--color-aes67)",
  ydif: "var(--color-ydif)",
  rf: "var(--color-rf)",
  st2110: "var(--color-st2110)",
  artnet: "var(--color-artnet)",
  sacn: "var(--color-sacn)",
  ir: "var(--color-ir)",
  timecode: "var(--color-timecode)",
  gigaace: "var(--color-gigaace)",
  dx5: "var(--color-dx5)",
  slink: "var(--color-slink)",
  soundgrid: "var(--color-soundgrid)",
  fibreace: "var(--color-fibreace)",
  dsnake: "var(--color-dsnake)",
  dxlink: "var(--color-dxlink)",
  gps: "var(--color-gps)",
  dars: "var(--color-dars)",
  rtmp: "var(--color-rtmp)",
  rtsp: "var(--color-rtsp)",
  "mpeg-ts": "var(--color-mpeg-ts)",
  digilink: "var(--color-digilink)",
  ebus: "var(--color-ebus)",
  "control-voltage": "var(--color-control-voltage)",
  "extron-exp": "var(--color-extron-exp)",
  pots: "var(--color-pots)",
  "blu-link": "var(--color-blu-link)",
  cresnet: "var(--color-cresnet)",
  dali: "var(--color-dali)",
  knx: "var(--color-knx)",
  nlight: "var(--color-nlight)",
  dcp: "var(--color-dcp)",
  fibra: "var(--color-fibra)",
  jeweller: "var(--color-jeweller)",
  "bus-2": "var(--color-bus-2)",
  com2bus: "var(--color-com2bus)",
  "bus-1": "var(--color-bus-1)",
  dss2: "var(--color-dss2)",
  sensor: "var(--color-sensor)",
  custom: "var(--color-custom)",
};

export const CONNECTOR_LABELS: Record<BuiltinConnectorType, string> = {
  bnc: "BNC",
  "hd-bnc": "HD-BNC",
  hdmi: "HDMI",
  displayport: "DisplayPort",
  vga: "VGA (DB15)",
  "xlr-3": "XLR-3",
  "xlr-4": "XLR-4",
  "xlr-5": "XLR-5",
  "trs-quarter": '1/4" TRS (6.35mm)',
  "ts-quarter": '1/4" TS (6.35mm)',
  "trs-eighth": '3.5mm TRS',
  "combo-xlr-trs": "XLR/TRS Combo",
  rj45: "RJ45",
  ethercon: "EtherCon",
  sfp: "SFP/SFP+",
  lc: "Fiber - LC",
  sc: "Fiber - SC",
  st: "Fiber - ST",
  "usb-a": "USB-A",
  "usb-b": "USB-B",
  "usb-c": "USB-C",
  db7w2: "D-Sub 7W2",
  db9: "DB9",
  db15: "DB15",
  db25: "DB25",
  "din-5": "DIN-5",
  phoenix: "Phoenix",
  "terminal-block": "Terminal Block",
  powercon: "powerCON",
  edison: "Edison",
  iec: "IEC C13/C14",
  "iec-c5": "IEC C5",
  "iec-c7": "IEC C7",
  "iec-c15": "IEC C15",
  "iec-c20": "IEC C20",
  schuko: "CEE Schuko (7/3/4)",
  "french-power": "CEE French Power (7/5/7)",
  europlug: "CEE Europlug (7/16)",
  "uk-power": "UK Power (BS 1363)",
  "cee17-16a-1p-230v": "CEE17 16A 1P+N+E (blue, 230V)",
  "cee17-32a-1p-230v": "CEE17 32A 1P+N+E (blue, 230V)",
  "cee17-63a-1p-230v": "CEE17 63A 1P+N+E (blue, 230V)",
  "cee17-125a-1p-230v": "CEE17 125A 1P+N+E (blue, 230V)",
  "cee17-16a-3p-400v": "CEE17 16A 3P+N+E (red, 400V)",
  "cee17-32a-3p-400v": "CEE17 32A 3P+N+E (red, 400V)",
  "cee17-63a-3p-400v": "CEE17 63A 3P+N+E (red, 400V)",
  "cee17-125a-3p-400v": "CEE17 125A 3P+N+E (red, 400V)",
  sc32: "L-Acoustics SC32",
  "pa-com-8": "PA-COM 8-pin",
  speakon: "speakON",
  socapex: "Socapex",
  multipin: "Multi-pin",
  rca: "RCA",
  toslink: "TOSLINK",
  barrel: "DC Barrel",
  banana: "Banana",
  "binding-post": "Binding Post",
  "binding-post-banana": "Binding Post (Banana)",
  dvi: "DVI",
  "mini-din-4": "Mini-DIN 4-pin",
  "mini-din-7": "Mini-DIN 7-pin",
  "mini-din-8": "Mini-DIN 8-pin",
  "mini-hdmi": "Mini HDMI",
  "micro-hdmi": "Micro HDMI",
  "mini-displayport": "Mini DisplayPort",
  "mini-xlr": "Mini XLR",
  opticalcon: "Fiber - opticalCON",
  "l5-20": "NEMA L5-20",
  "l6-20": "NEMA L6-20",
  "l6-30": "NEMA L6-30",
  "l21-30": "NEMA L21-30",
  "cam-lok": "Cam-Lok",
  "powercon-true1": "powerCON TRUE1",
  rj11: "RJ11",
  rj12: "RJ12",
  qsfp: "QSFP+",
  qsfp28: "QSFP28",
  "qsfp-dd": "QSFP-DD",
  mpo: "Fiber - MPO/MTP",
  digilink: "DigiLink",
  "pcie-6pin": "PCIe 6-pin Aux",
  "lemo-2pin": "LEMO 2-pin",
  "lemo-4pin": "LEMO 4-pin",
  "lemo-5pin": "LEMO 5-pin",
  "kycon-4pin": "Kycon 4-pin",
  "usb-mini": "Mini USB",
  "usb-micro": "Micro USB",
  "trs-2.5mm": "2.5mm TRS",
  "reverse-tnc": "Reverse TNC",
  sma: "SMA",
  db37: "DB37",
  "d-tap": "D-Tap",
  "v-mount": "V-Mount",
  "f-connector": "F-Connector",
  wireless: "Wireless",
  "solder-cup": "Solder Cup",
  "punch-down-110": "Punch-down (110)",
  "punch-down-66": "Punch-down (66)",
  "krone-idc": "Krone IDC",
  "d-hole-insert": "D-Hole Insert",
  none: "None",
  other: "Other",
};

/** Which visual side of the device a port appears on (respects flip). */
export function portSide(p: Port): "left" | "right" {
  if (p.direction === "input") return p.flipped ? "right" : "left";
  if (p.direction === "output") return p.flipped ? "left" : "right";
  // bidirectional and passthrough: default left; flipped swaps side
  return p.flipped ? "right" : "left";
}

export const SIGNAL_LABELS: Record<BuiltinSignalType, string> = {
  sdi: "SDI",
  hdmi: "HDMI",
  ndi: "NDI",
  dante: "Dante",
  avb: "AVB",
  "analog-audio": "Analog",
  "speaker-level": "Speaker",
  bluetooth: "Bluetooth",
  aes: "AES",
  dmx: "DMX",
  madi: "MADI",
  usb: "USB",
  ethernet: "Ethernet",
  fiber: "Fiber",
  displayport: "DisplayPort",
  hdbaset: "HDBaseT",
  srt: "SRT",
  genlock: "Genlock",
  gpio: "GPIO",
  "contact-closure": "Contact Closure",
  rs422: "RS-422",
  rs485: "RS-485",
  serial: "RS-232 / Serial",
  thunderbolt: "Thunderbolt",
  composite: "Composite",
  "s-video": "S-Video",
  vga: "VGA",
  dvi: "DVI",
  power: "Power",
  "power-l1": "L1 (Phase A)",
  "power-l2": "L2 (Phase B)",
  "power-l3": "L3 (Phase C)",
  "power-neutral": "Neutral",
  "power-ground": "Ground",
  midi: "MIDI",
  tally: "Tally",
  spdif: "S/PDIF",
  adat: "ADAT",
  ultranet: "Ultranet",
  aes50: "AES50",
  stageconnect: "StageConnect",
  wordclock: "Word Clock",
  aes67: "AES67",
  ydif: "YDIF",
  rf: "RF",
  st2110: "ST 2110",
  artnet: "Art-Net",
  sacn: "sACN",
  ir: "IR",
  timecode: "Timecode",
  gigaace: "GigaACE",
  dx5: "DX5",
  slink: "SLink",
  soundgrid: "SoundGrid",
  fibreace: "fibreACE",
  dsnake: "dSnake",
  dxlink: "DX Link",
  gps: "GPS",
  dars: "DARS",
  rtmp: "RTMP",
  rtsp: "RTSP",
  "mpeg-ts": "MPEG-TS",
  "component-video": "Component Video",
  digilink: "DigiLink",
  ebus: "eBUS",
  "control-voltage": "0-10V Control",
  "extron-exp": "Extron EXP",
  pots: "POTS",
  "blu-link": "BLU link",
  cresnet: "Cresnet",
  dali: "DALI",
  knx: "KNX",
  fibra: "Ajax Fibra",
  jeweller: "Ajax Jeweller",
  "bus-2": "Telenot BUS-2",
  com2bus: "Telenot com2BUS",
  "bus-1": "Telenot BUS-1",
  dss2: "Telenot Funk (DSS2)",
  nlight: "nLight",
  dcp: "Yamaha DCP",
  sensor: "Sensor",
  custom: "Custom",
};

/** Signal types organized by functional group (for searchable dropdowns) */
export const SIGNAL_GROUPS: Record<string, BuiltinSignalType[]> = {
  "Video": ["sdi", "hdmi", "displayport", "dvi", "composite", "component-video", "s-video", "vga"],
  "Video over IP": ["ndi", "srt", "hdbaset", "st2110"],
  "Audio": ["analog-audio", "speaker-level", "bluetooth", "aes", "dante", "avb", "aes67", "madi", "spdif", "adat", "ultranet", "aes50", "stageconnect", "ydif", "soundgrid", "gigaace", "dx5", "dsnake", "slink", "fibreace", "digilink", "extron-exp", "pots", "blu-link"],
  "Network": ["ethernet", "fiber"],
  "Control / Data": ["dmx", "artnet", "sacn", "rs422", "rs485", "serial", "gpio", "contact-closure", "ir", "midi", "tally", "usb", "thunderbolt", "dxlink", "ebus", "control-voltage", "cresnet", "nlight", "dcp", "sensor"],
  "Building Automation": ["dali", "knx"],
  "Security": ["fibra", "jeweller", "bus-2", "com2bus", "bus-1", "dss2"],
  "Sync / Clock": ["genlock", "wordclock", "timecode", "dars", "gps"],
  "Power": ["power", "power-l1", "power-l2", "power-l3", "power-neutral", "power-ground"],
  "Streaming": ["rtmp", "rtsp", "mpeg-ts", "rf"],
  "Other": ["custom"],
};

/** Connector types organized by functional group (for searchable dropdowns) */
export const CONNECTOR_GROUPS: Record<string, BuiltinConnectorType[]> = {
  "Video": ["bnc", "hd-bnc", "hdmi", "mini-hdmi", "micro-hdmi", "displayport", "mini-displayport", "dvi", "vga"],
  "Audio": ["xlr-3", "xlr-4", "xlr-5", "mini-xlr", "combo-xlr-trs", "trs-quarter", "ts-quarter", "trs-eighth", "trs-2.5mm", "rca", "din-5", "mini-din-4", "mini-din-7", "mini-din-8", "toslink"],
  "Network / Data": ["rj45", "ethercon", "sfp", "lc", "sc", "st", "opticalcon", "qsfp", "qsfp28", "qsfp-dd", "mpo", "rj11", "rj12"],
  "USB": ["usb-a", "usb-b", "usb-c", "usb-mini", "usb-micro"],
  "D-Sub / Serial": ["db9", "db15", "db25", "db37", "db7w2", "lemo-5pin"],
  "Power": ["iec", "iec-c5", "iec-c7", "iec-c15", "iec-c20", "powercon", "powercon-true1", "edison", "schuko", "french-power", "europlug", "uk-power", "cee17-16a-1p-230v", "cee17-32a-1p-230v", "cee17-63a-1p-230v", "cee17-125a-1p-230v", "cee17-16a-3p-400v", "cee17-32a-3p-400v", "cee17-63a-3p-400v", "cee17-125a-3p-400v", "barrel", "l5-20", "l6-20", "l6-30", "l21-30", "cam-lok", "socapex", "pcie-6pin", "lemo-2pin", "lemo-4pin", "kycon-4pin", "d-tap", "v-mount"],
  "Speaker": ["speakon", "sc32", "pa-com-8", "banana", "binding-post", "binding-post-banana"],
  "Terminal": ["phoenix", "terminal-block", "multipin", "solder-cup", "punch-down-110", "punch-down-66", "krone-idc"],
  "RF": ["reverse-tnc", "sma", "f-connector"],
  "Other": ["wireless", "digilink", "d-hole-insert", "none", "other"],
};
