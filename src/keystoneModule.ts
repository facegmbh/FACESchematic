/**
 * Keystone modules for the slots of a patch panel: a 19″ Keystone-Modulträger comes empty,
 * and each slot takes its own module — RJ45, HDMI, BNC, LC … — whose connector sits on both
 * faces and whose signal the circuit carries. An empty slot is a blank (Blindmodul).
 */
import type { ConnectorType, Port, SignalType } from "./types";

export interface KeystoneModul {
  connector: ConnectorType;
  signal: SignalType;
}

/** The modules a slot can take, in the order the picker offers them. */
export const KEYSTONE_MODULE: KeystoneModul[] = [
  { connector: "rj45", signal: "ethernet" },
  { connector: "hdmi", signal: "hdmi" },
  { connector: "displayport", signal: "displayport" },
  { connector: "usb-a", signal: "usb" },
  { connector: "usb-c", signal: "usb" },
  { connector: "bnc", signal: "sdi" },
  { connector: "lc", signal: "fiber" },
  { connector: "sc", signal: "fiber" },
  { connector: "xlr-3", signal: "analog-audio" },
  { connector: "rca", signal: "analog-audio" },
  { connector: "trs-eighth", signal: "analog-audio" },
  { connector: "toslink", signal: "spdif" },
];

/** The module a slot holds: its front connector, "" for a blank. */
export function modulVon(port: Port): ConnectorType | "" {
  return port.frontConnectorType ?? port.connectorType ?? port.rearConnectorType ?? "";
}

/** The slot with another module in it; "" takes the module out. */
export function mitModul(port: Port, connector: ConnectorType | ""): Port {
  const {
    connectorType: _c, rearConnectorType: _r, frontConnectorType: _f,
    rearGender: _rg, frontGender: _fg, gender: _g, inheritsSignal: _i, ...rest
  } = port;
  if (!connector) return { ...rest, signalType: "custom", inheritsSignal: true };
  const signal = KEYSTONE_MODULE.find((m) => m.connector === connector)?.signal;
  return signal
    ? { ...rest, signalType: signal, rearConnectorType: connector, frontConnectorType: connector }
    : { ...rest, signalType: "custom", inheritsSignal: true, rearConnectorType: connector, frontConnectorType: connector };
}

/** Connectors drawn as a round hole on the panel face; all others sit in a keystone slot. */
const RUND = /^(xlr|mini-xlr|combo|bnc|hd-bnc|trs|ts-|rca|speakon|powercon|opticalcon|din|mini-din|st$|ethercon)/;

export function istRund(connector: string): boolean {
  return RUND.test(connector);
}
