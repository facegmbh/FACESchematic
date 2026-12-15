import type { DeviceData, Port } from "../types";
import { nimmtVerbindung, type PortDisplay } from "../patchCircuits";
import { KEYSTONE_TRAEGER_ID, istDSerie, modulVon } from "../keystoneModule";
import { inferRackHeightU } from "../rackUtils";
import { connectorLabel, signalCssColor } from "../typeRegistry";
import { EAR_W, KEYSTONE_H, KEYSTONE_W, RACK_W, frontLayout } from "../patchPanelFace";

/** Short text on a module the drawing has no shape for. */
const kurz = (c: string) => connectorLabel(c).replace(/\s*\(.*\)$/, "").slice(0, 6);

const SCHWARZ = "#18191c";
const LOCH = "#050506";
const NICKEL = "#c3c7ce";

/** The connector of a keystone module, drawn at its real size around (x, y), in mm. */
function Buchse({ c, x, y }: { c: string; x: number; y: number }) {
  switch (c) {
    case "rj45":
      return (
        <g>
          <path d={`M${x - 5.85} ${y - 4.6} h11.7 v8.4 h-3.2 v1.8 h-5.3 v-1.8 h-3.2 z`} fill={LOCH} stroke="#3a3c41" strokeWidth={0.2} />
          {Array.from({ length: 8 }, (_, i) => (
            <line key={i} x1={x - 4.2 + i * 1.2} y1={y - 4.2} x2={x - 4.2 + i * 1.2} y2={y - 2.4} stroke="#b8962e" strokeWidth={0.35} />
          ))}
        </g>
      );
    case "ethercon":
      return <path d={`M${x - 5.85} ${y - 4.6} h11.7 v8.4 h-3.2 v1.8 h-5.3 v-1.8 h-3.2 z`} fill={LOCH} stroke="#3a3c41" strokeWidth={0.2} />;
    case "hdmi":
      return (
        <g>
          <path d={`M${x - 7} ${y - 2.25} h14 v2.2 l-1.75 2.3 h-10.5 l-1.75 -2.3 z`} fill={LOCH} stroke="#3a3c41" strokeWidth={0.2} />
          <rect x={x - 5.2} y={y - 1.2} width={10.4} height={1} fill="#8a8f98" />
        </g>
      );
    case "displayport":
      return <path d={`M${x - 6.4} ${y - 2.4} h12.8 v4.8 h-11.2 l-1.6 -1.6 z`} fill={LOCH} stroke="#3a3c41" strokeWidth={0.2} />;
    case "usb-a":
      return (
        <g>
          <rect x={x - 6} y={y - 2.3} width={12} height={4.6} fill={LOCH} stroke={NICKEL} strokeWidth={0.4} />
          <rect x={x - 5} y={y - 2.3} width={10} height={1.9} fill="#2563eb" />
        </g>
      );
    case "usb-c":
      return (
        <g>
          <rect x={x - 4.2} y={y - 1.3} width={8.4} height={2.6} rx={1.3} fill={LOCH} stroke={NICKEL} strokeWidth={0.35} />
          <rect x={x - 3.2} y={y - 0.35} width={6.4} height={0.7} fill="#6b7280" />
        </g>
      );
    case "lc":
      return (
        <g>
          <rect x={x - 6} y={y - 3.5} width={12} height={7} rx={0.6} fill="#22d3ee" />
          <rect x={x - 4.9} y={y - 1.8} width={3.6} height={3.6} fill={LOCH} />
          <rect x={x + 1.3} y={y - 1.8} width={3.6} height={3.6} fill={LOCH} />
        </g>
      );
    case "sc":
      return (
        <g>
          <rect x={x - 3.7} y={y - 4.5} width={7.4} height={9} rx={0.6} fill="#2563eb" />
          <rect x={x - 2.5} y={y - 3.2} width={5} height={6.4} fill={LOCH} />
        </g>
      );
    case "bnc":
    case "hd-bnc":
      return (
        <g>
          <circle cx={x} cy={y} r={4.75} fill={NICKEL} stroke="#8b8f96" strokeWidth={0.25} />
          <circle cx={x} cy={y} r={2.4} fill={LOCH} />
          <circle cx={x} cy={y} r={0.5} fill="#d4af37" />
        </g>
      );
    case "rca":
      return (
        <g>
          <circle cx={x} cy={y} r={4} fill="#d4af37" />
          <circle cx={x} cy={y} r={1.6} fill={LOCH} />
        </g>
      );
    case "trs-eighth":
      return (
        <g>
          <circle cx={x} cy={y} r={3} fill={NICKEL} />
          <circle cx={x} cy={y} r={1.8} fill={LOCH} />
        </g>
      );
    case "toslink":
      return <path d={`M${x - 2.4} ${y - 3.25} h4.8 l1.7 1.7 v4.8 h-8.2 v-4.8 z`} fill={LOCH} stroke="#3a3c41" strokeWidth={0.2} />;
    case "xlr-3":
    case "xlr-5":
      return <XlrEinsatz x={x} y={y} r={6.2} pins={c === "xlr-5" ? 5 : 3} />;
    default:
      return (
        <text x={x} y={y + 1} textAnchor="middle" fontSize={2.6} fontWeight={600} fill="#9ca3af">{kurz(c)}</text>
      );
  }
}

function XlrEinsatz({ x, y, r, pins }: { x: number; y: number; r: number; pins: 3 | 5 }) {
  const lagen = pins === 3 ? [[-0.42, -0.25], [0.42, -0.25], [0, 0.45]] : [[-0.45, -0.15], [0.45, -0.15], [-0.28, 0.4], [0.28, 0.4], [0, -0.48]];
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={NICKEL} stroke="#8b8f96" strokeWidth={0.25} />
      <circle cx={x} cy={y} r={r * 0.85} fill="#0c0c0d" />
      {lagen.map(([dx, dy], i) => <circle key={i} cx={x + dx * r} cy={y + dy * r} r={r * 0.12} fill="#2a2b2f" stroke="#55585f" strokeWidth={0.15} />)}
      <rect x={x - r * 0.12} y={y - r * 0.98} width={r * 0.24} height={r * 0.22} fill="#55585f" />
    </g>
  );
}

/** A Neutrik D-size housing: 26 × 31 mm flange, two M3 screws on the diagonal. */
function DGehaeuse({ c, x, y, rand }: { c: string; x: number; y: number; rand?: { farbe: string; breite: number } }) {
  return (
    <g>
      <rect x={x - 13} y={y - 15.5} width={26} height={31} rx={2} fill={SCHWARZ} stroke={rand?.farbe ?? "#3a3c41"} strokeWidth={rand?.breite ?? 0.25} />
      {[[-9.5, -12], [9.5, 12]].map(([dx, dy], i) => (
        <g key={i}>
          <circle cx={x + dx} cy={y + dy} r={1.6} fill={NICKEL} />
          <line x1={x + dx - 1} y1={y + dy} x2={x + dx + 1} y2={y + dy} stroke="#6b6f76" strokeWidth={0.35} />
        </g>
      ))}
      {c.startsWith("xlr") || c.startsWith("combo") ? (
        <XlrEinsatz x={x} y={y} r={11} pins={c === "xlr-5" ? 5 : 3} />
      ) : (
        <g>
          <circle cx={x} cy={y} r={11} fill={NICKEL} stroke="#8b8f96" strokeWidth={0.25} />
          <circle cx={x} cy={y} r={9.4} fill="#0c0c0d" />
          {c === "ethercon" ? <Buchse c="ethercon" x={x} y={y} /> : <text x={x} y={y + 1} textAnchor="middle" fontSize={3} fill="#9ca3af">{kurz(c)}</text>}
        </g>
      )}
    </g>
  );
}

/** One rack screw in its oval slot. */
function Schraube({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x - 5} y={y - 3.25} width={10} height={6.5} rx={3.25} fill="#7c8088" />
      <circle cx={x} cy={y} r={4.9} fill="#dcdee2" stroke="#8b8f96" strokeWidth={0.3} />
      <circle cx={x} cy={y} r={3.6} fill="none" stroke="#c4c7cc" strokeWidth={0.25} />
      <line x1={x - 2.1} y1={y} x2={x + 2.1} y2={y} stroke="#5b5f66" strokeWidth={0.75} strokeLinecap="round" transform={`rotate(20 ${x} ${y})`} />
      <line x1={x} y1={y - 2.1} x2={x} y2={y + 2.1} stroke="#5b5f66" strokeWidth={0.75} strokeLinecap="round" transform={`rotate(20 ${x} ${y})`} />
    </g>
  );
}

/** Characters of a designation that fit the strip under a port. */
const streifen = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export interface PatchPanelFaceProps {
  data: DeviceData;
  ports: Port[];
  displays: (PortDisplay | null)[];
  selectedIdx: number;
  tracedEdgeId: string | null;
  assigning: boolean;
  ariaLabel: string;
  tooltip: (i: number) => string;
  onPort: (i: number) => void;
  onHover: (edgeId: string | null) => void;
}

/** The front of a 19″ patch panel at its real proportions, drawn in millimetres so it grows
 *  with the page. Keystone modules in their cut-outs, D-size housings with their screws. */
export default function PatchPanelFace(p: PatchPanelFaceProps) {
  const module = p.ports.map(modulVon);
  const keystone = p.data.templateId === KEYSTONE_TRAEGER_ID || module.some((m) => !m);
  const dSerie = !keystone && module.every((m) => istDSerie(m));
  const hoeheU = p.data.heightMm ? inferRackHeightU(p.data) : undefined;
  const f = frontLayout(p.ports.length, { dSerie, hoeheU });
  const zeichen = Math.floor((f.teilung - 2) / 1.5);

  return (
    <svg
      viewBox={`0 0 ${RACK_W} ${f.heightMm}`}
      className="block w-full h-auto select-none"
      role="img"
      aria-label={p.ariaLabel}
    >
      <rect x={0.15} y={0.15} width={RACK_W - 0.3} height={f.heightMm - 0.3} rx={0.8} fill="#f4f4f5" stroke="#c4c7cc" strokeWidth={0.3} />
      {[EAR_W, RACK_W - EAR_W].map((x) => <line key={x} x1={x} y1={0.3} x2={x} y2={f.heightMm - 0.3} stroke="#e1e3e6" strokeWidth={0.3} />)}
      {f.schrauben.map((s, i) => <Schraube key={i} x={s.x} y={s.y} />)}

      {p.ports.map((port, i) => {
        const { cx, cy, bandTop } = f.ports[i];
        const display = p.displays[i];
        const c = module[i];
        const traced = !!display?.edgeId && p.tracedEdgeId === display.edgeId;
        const selected = p.selectedIdx === i;
        const frei = nimmtVerbindung(display) && !!c && p.assigning;
        const rand = traced ? { farbe: "#f59e0b", breite: 0.8 } : selected ? { farbe: "#2563eb", breite: 0.8 } : frei ? { farbe: "#3b82f6", breite: 0.6 } : undefined;
        const strip = display?.dose?.nummer ?? display?.rear?.cableLabel ?? display?.front?.cableLabel;
        const unten = dSerie ? cy + 17 : cy + KEYSTONE_H / 2 + 1.2;
        return (
          <g
            key={port.id}
            className="cursor-pointer"
            onClick={() => p.onPort(i)}
            onMouseEnter={() => { if (display?.edgeId) p.onHover(display.edgeId); }}
            onMouseLeave={() => { if (display?.edgeId) p.onHover(null); }}
          >
            <title>{p.tooltip(i)}</title>
            <rect x={cx - f.teilung / 2} y={bandTop} width={f.teilung} height={f.band} fill="transparent" />
            {!dSerie && (
              <text x={cx} y={cy - KEYSTONE_H / 2 - 1.4} textAnchor="middle" fontSize={2.6} fontWeight={600} fill="#55585f" fontFamily="ui-monospace, monospace">
                {String(i + 1).padStart(2, "0")}
              </text>
            )}
            {dSerie ? (
              <DGehaeuse c={c} x={cx} y={cy} rand={rand} />
            ) : (
              <>
                <rect
                  x={cx - KEYSTONE_W / 2} y={cy - KEYSTONE_H / 2} width={KEYSTONE_W} height={KEYSTONE_H} rx={0.6}
                  fill={c ? SCHWARZ : "#ebecef"}
                  stroke={rand?.farbe ?? (c ? "#2c2e33" : "#b9bcc3")}
                  strokeWidth={rand?.breite ?? 0.25}
                />
                {c && <Buchse c={c} x={cx} y={cy - 1.5} />}
              </>
            )}
            {strip && (
              <g>
                <rect x={cx - f.teilung / 2 + 0.8} y={unten} width={f.teilung - 1.6} height={4.8} rx={0.4} fill="#fff" stroke="#c4c7cc" strokeWidth={0.2} />
                <rect x={cx - f.teilung / 2 + 0.8} y={unten} width={0.7} height={4.8} fill={display?.signalType ? signalCssColor(display.signalType) : "#9ca3af"} />
                <text x={cx + 0.3} y={unten + 3.4} textAnchor="middle" fontSize={2.5} fill="#111" fontFamily="ui-monospace, monospace">
                  {streifen(strip, zeichen)}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
