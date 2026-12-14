/**
 * Where everything sits on the front of a 19″ patch panel, in millimetres (EIA-310): the
 * panel is 482.6 mm wide and 44.45 mm a rack unit, the mounting holes 465.1 mm apart, two a
 * side in every unit at 6.35 and 38.1 mm from its top. Keystone modules sit in 14.9 × 19.3 mm
 * cut-outs, 24 a row at 18 mm; Neutrik D-size housings, 16 a row.
 */
export const RACK_W = 482.6;
export const RACK_U = 44.45;
export const EAR_W = (RACK_W - 450.85) / 2;
export const LOCH_X = (RACK_W - 465.1) / 2;
export const LOCH_Y = [6.35, 38.1];
export const KEYSTONE_W = 14.9;
export const KEYSTONE_H = 19.3;

export interface FrontLayout {
  heightMm: number;
  hoehenEinheiten: number;
  reihen: number;
  proReihe: number;
  teilung: number;
  /** Height of one row band. */
  band: number;
  /** Centre of every port and the top of its row band. */
  ports: { cx: number; cy: number; bandTop: number }[];
  /** Screw holes, both sides. */
  schrauben: { x: number; y: number }[];
}

/** `hoeheU`: the panel's own height in rack units, when its template knows it. */
export function frontLayout(anzahl: number, opts: { dSerie: boolean; hoeheU?: number }): FrontLayout {
  const proReiheMax = opts.dSerie ? 16 : 24;
  const reihen = Math.max(1, Math.ceil(anzahl / proReiheMax));
  const proReihe = Math.min(proReiheMax, Math.max(1, Math.ceil(anzahl / reihen)));
  const teilung = opts.dSerie ? 27 : 18;
  const hoehenEinheiten = Math.max(reihen, Math.round(opts.hoeheU ?? 0));
  const heightMm = hoehenEinheiten * RACK_U;
  const band = heightMm / reihen;
  const x0 = (RACK_W - proReihe * teilung) / 2 + teilung / 2;
  const ports = Array.from({ length: anzahl }, (_, i) => {
    const r = Math.floor(i / proReihe);
    const bandTop = r * band;
    return { cx: x0 + (i % proReihe) * teilung, cy: bandTop + band / 2 - 1, bandTop };
  });
  const schrauben: { x: number; y: number }[] = [];
  for (let u = 0; u < hoehenEinheiten; u++) {
    for (const y of LOCH_Y) for (const x of [LOCH_X, RACK_W - LOCH_X]) schrauben.push({ x, y: u * RACK_U + y });
  }
  return { heightMm, hoehenEinheiten, reihen, proReihe, teilung, band, ports, schrauben };
}
