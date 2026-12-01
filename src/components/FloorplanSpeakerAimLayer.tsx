import type { SpeakerPlacement } from "../speakerSpl";

/** Over the symbols: the arrow is how the loudspeaker is read on a simulation. */
const AIM_Z = 30;
const AIM_COLOR = "#0f172a";

interface Props {
  mmToPx: (mm: number) => number;
  sheetPx: { w: number; h: number };
  zoom: number;
  speakers: readonly SpeakerPlacement[];
}

/**
 * Where each loudspeaker points, on a Simulationsplan.
 *
 * A box gets an arrow along its axis, as long as the axis is flat: tilted down, the arrow
 * shortens with the cosine, the way the axis itself looks from above. A loudspeaker that
 * radiates at the floor gets a ring — there is no direction to show — and, once it is
 * tilted off the vertical, a short arrow towards where it is tilted.
 */
export default function FloorplanSpeakerAimLayer({ mmToPx, sheetPx, zoom, speakers }: Props) {
  if (speakers.length === 0) return null;
  const scale = Math.max(zoom, 0.05);
  const length = 34 / scale;
  const head = 7 / scale;
  return (
    <svg className="absolute" data-testid="simulation-aim"
      style={{ left: 0, top: 0, width: sheetPx.w, height: sheetPx.h, zIndex: AIM_Z, pointerEvents: "none", overflow: "visible" }}>
      {speakers.map((sp, i) => {
        const x = mmToPx(sp.positionMm.x);
        const y = mmToPx(sp.positionMm.y);
        const tilt = (sp.tiltDeg * Math.PI) / 180;
        // How much of the axis lies in the plane of the sheet.
        const flat = sp.aim === "down" ? Math.sin(tilt) : Math.cos(tilt);
        const heading = (sp.rotationDeg * Math.PI) / 180;
        const len = length * Math.abs(flat);
        const dir = flat < 0 ? heading + Math.PI : heading;
        const ex = x + Math.cos(dir) * len;
        const ey = y + Math.sin(dir) * len;
        const wing = (a: number) => `${ex - Math.cos(dir + a) * head},${ey - Math.sin(dir + a) * head}`;
        return (
          <g key={sp.id ?? i} data-testid={`simulation-aim-${sp.id ?? i}`} data-heading={Math.round(sp.rotationDeg)}>
            {sp.aim === "down" && <circle cx={x} cy={y} r={11 / scale} fill="none" stroke={AIM_COLOR} strokeWidth={1.5 / scale} strokeDasharray={`${3 / scale} ${2 / scale}`} />}
            {len > 2 / scale && (
              <>
                <line x1={x} y1={y} x2={ex} y2={ey} stroke="#ffffff" strokeWidth={4 / scale} strokeLinecap="round" />
                <line x1={x} y1={y} x2={ex} y2={ey} stroke={AIM_COLOR} strokeWidth={1.8 / scale} strokeLinecap="round" />
                <polygon points={`${ex},${ey} ${wing(0.45)} ${wing(-0.45)}`} fill={AIM_COLOR} stroke="#ffffff" strokeWidth={0.8 / scale} />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
