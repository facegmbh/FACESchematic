/**
 * Task 70 (SPEC-verteiler-aufbau.md, „Was gezeichnet wird“): the Aufbauplan as SVG, in real
 * millimetres. Per rail the TS 35, the devices (CAD front view from the template, else a plain
 * housing TE wide), the terminal strips in true width with number, destination and busbar
 * section, the dimensions and the free room. A pure function of the page, the result of
 * aufbauBerechnen and the templates; the screen scales it, the PDF (Task 71) will draw it too.
 *
 * Heights: a DIN-rail device is symmetric about the rail (DIN 43880), so its view is centred
 * on it. A terminal's view sits where its template's `schieneMm` says — read off the maker's
 * side view; without it the part is centred too.
 */
import type { DeviceTemplate, GeraeteAnsicht, VerteilerElement, VerteilerPage } from "../types";
import type { AufbauErgebnis, AufbauGeraet, AufbauLeiste, AufbauReihe } from "./aufbau";
import { reiheName, TE_MM } from "./aufbau";
import type { KlemmenPlatz, Klemmleiste } from "./klemmenAusAbgaengen";
import { findElement, kennzeichen } from "./model";
import { ansichtInnen, KLAERUNG } from "./svg";

type VorlageFn = (id: string) => DeviceTemplate | undefined;

/** Margin around the drawing, and room left of the rails for nothing but air. */
const RAND = 20;
/** Height of the plain housing of a device without front view (DIN 43880: 90 mm). */
const GEHAEUSE_H = 90;
const SCHIENE_H = 35;
const TITEL_H = 10;
/** Height of a terminal without view (the AITB 2.5 is 104.6 mm). */
const KLEMME_H = 100;
const FONT = "Liberation Sans, Arial, sans-serif";
const BLAU = "#2563eb";
const N_BLAU = "#1d3fd1";
const ROT = "#b91c1c";

const n = (v: number) => String(Math.round(v * 100) / 100);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (s: string) => esc(s).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const mm = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");

function text(x: number, y: number, s: string, size: number, o: { anchor?: "start" | "middle" | "end"; rot?: number; bold?: boolean; color?: string; data?: string } = {}): string {
  const anchor = o.anchor && o.anchor !== "start" ? ` text-anchor="${o.anchor}"` : "";
  const rot = o.rot ? ` transform="rotate(${o.rot} ${n(x)} ${n(y)})"` : "";
  return `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}"${o.bold ? ' font-weight="bold"' : ""} fill="${o.color ?? "#000000"}" font-family="${FONT}"${anchor}${rot}${o.data ?? ""}>${esc(s)}</text>`;
}

/** Where a device or strip piece is on the drawing, for pointer hits and drops. */
export interface AufbauReiheGeo {
  index: number;
  art: AufbauReihe["art"];
  /** The rail's middle and the band of the rail row, drawing mm. */
  y: number;
  y1: number;
  y2: number;
  /** Left end of the rail. */
  x0: number;
  geraete: { elementId: string; x1: number; x2: number }[];
}

export interface AufbauBild {
  breite: number;
  hoehe: number;
  svg: string;
  reihen: AufbauReiheGeo[];
}

/** A short line for a device without front view: what it is and its rating. */
function geraeteText(e: VerteilerElement): string {
  const k = e.kennwerte;
  const kurz: Partial<Record<VerteilerElement["art"], string>> = {
    ls: "LS", fi: "FI", fils: "FI/LS", sicherung: "F", sls: "SLS", hauptschalter: "Q", spd: "SPD", zaehler: "kWh",
    schuetz: "K", aktor: "Aktor", schalter: "S", stromstoss: "Stromst.", zeitschalter: "Uhr", netzteil: "NT",
  };
  const wert = [k.charakteristik && k.nennstromA ? `${k.charakteristik}${k.nennstromA}` : k.nennstromA ? `${k.nennstromA} A` : "", k.differenzstromMa ? `${k.differenzstromMa} mA` : ""].filter(Boolean).join(" ");
  return [kurz[e.art] ?? "", e.pole, wert].filter(Boolean).join(" ");
}

function ansichtGruppe(a: GeraeteAnsicht, x: number, y: number, color: string, data: string): string {
  return `<g transform="translate(${n(x)} ${n(y)})"${data}>${ansichtInnen(a, 1, color)}</g>`;
}

/** Device row: the devices on the rail, labels under them. */
function geraeteZeichnen(out: string[], g: AufbauGeraet, x0: number, y: number, page: VerteilerPage, vorlage: VorlageFn, kz: Map<string, string>, selected: string | undefined, stapel: Map<number, number>): { x1: number; x2: number; unten: number } {
  const e = findElement(page, g.elementId);
  if (!e) return { x1: x0, x2: x0, unten: y };
  const x = x0 + g.xMm;
  const color = selected === e.id ? BLAU : "#000000";
  const data = ` data-element="${attr(e.id)}"`;
  const name = kz.get(e.id) ?? "";
  let unten: number;
  if (g.breiteMm === undefined) {
    // No width: a tag above the row where it would stand, taking no room; tags at one place stack.
    const k = stapel.get(g.xMm) ?? 0;
    stapel.set(g.xMm, k + 1);
    const yt = y - GEHAEUSE_H / 2 - 4 - k * 4.5;
    out.push(`<g${data}><line x1="${n(x)}" y1="${n(yt + 1)}" x2="${n(x)}" y2="${n(y - GEHAEUSE_H / 2)}" stroke="${ROT}" stroke-width="0.3"/>${text(x + 1, yt, `${name} ?`, 3, { color: ROT, bold: true })}</g>`);
    return { x1: x - 1, x2: x + 1, unten: y };
  }
  const a = e.templateId ? vorlage(e.templateId)?.verteiler?.ansicht : undefined;
  if (a) {
    out.push(ansichtGruppe(a, x + (g.breiteMm - a.w) / 2, y - a.h / 2, color, data));
    unten = y + a.h / 2;
  } else {
    const w = g.breiteMm;
    const h = GEHAEUSE_H;
    out.push(
      `<g${data}><rect x="${n(x)}" y="${n(y - h / 2)}" width="${n(w)}" height="${n(h)}" fill="#ffffff" stroke="${color}" stroke-width="0.35"/>` +
        `<rect x="${n(x + 1)}" y="${n(y - 22.5)}" width="${n(w - 2)}" height="45" fill="none" stroke="${color}" stroke-width="0.18"/>` +
        text(x + w / 2, y - 8, geraeteText(e), Math.min(3, w / 4), { anchor: "middle", color, rot: w < 20 ? -90 : 0 }) +
        `</g>`,
    );
    unten = y + h / 2;
  }
  out.push(text(x + g.breiteMm / 2, unten + 5, name, 3.2, { anchor: "middle", bold: true, color, data }));
  if (e.bezeichnung) {
    const b = e.bezeichnung.length > 40 ? `${e.bezeichnung.slice(0, 39)}…` : e.bezeichnung;
    out.push(text(x + g.breiteMm / 2 + 1, unten + 8, b, 2.4, { anchor: "end", rot: -90, color: "#374151", data }));
  }
  if (g.hand) out.push(text(x + 1, y - (a ? a.h / 2 : GEHAEUSE_H / 2) - 1.5, "✋", 3, { color: "#b45309" }));
  return { x1: x, x2: x + g.breiteMm, unten: unten + 8 + Math.min(40, (e.bezeichnung?.length ?? 0) * 1.25) };
}

interface TeilBild {
  p: KlemmenPlatz;
  x: number;
  w?: number;
}

/** Terminal row: one strip piece with its parts, numbers above, destinations under. */
function leisteZeichnen(out: string[], piece: AufbauLeiste, l: Klemmleiste, x0: number, y: number, vorlage: VorlageFn): number {
  const teile: TeilBild[] = [];
  let x = x0 + piece.xMm;
  const ew = l.plaetze[0];
  if (piece.teil > 1 && ew) {
    teile.push({ p: ew, x, w: ew.breiteMm });
    x += ew.breiteMm ?? 0;
  }
  for (const p of l.plaetze.slice(piece.von, piece.bis)) {
    teile.push({ p, x, w: p.breiteMm });
    x += p.breiteMm ?? 0;
  }
  if (piece.teil < piece.teile && ew) {
    teile.push({ p: ew, x, w: ew.breiteMm });
    x += ew.breiteMm ?? 0;
  }
  let oben = y - KLEMME_H / 2;
  let unten = y + KLEMME_H / 2;
  for (const t of teile) {
    const k = t.p.vorlageId ? vorlage(t.p.vorlageId)?.klemme : undefined;
    if (t.w === undefined) {
      out.push(`<rect x="${n(t.x - 1)}" y="${n(y - 30)}" width="2" height="60" fill="none" stroke="${ROT}" stroke-width="0.3" stroke-dasharray="1 0.8"/>`);
      out.push(text(t.x, y - 32, `${t.p.typ}: Breite offen`, 2.2, { rot: -90, color: ROT }));
      continue;
    }
    if (k?.ansicht) {
      const top = y - (k.schieneMm ?? k.ansicht.h / 2);
      out.push(ansichtGruppe(k.ansicht, t.x, top, "#000000", ` data-teil="${attr(t.p.typ)}"`));
      oben = Math.min(oben, top);
      unten = Math.max(unten, top + k.ansicht.h);
    } else {
      out.push(`<rect x="${n(t.x)}" y="${n(y - KLEMME_H / 2)}" width="${n(t.w)}" height="${KLEMME_H}" fill="#ffffff" stroke="#000000" stroke-width="0.2"/>`);
      if (t.w >= 2) out.push(text(t.x + t.w / 2 + 0.8, y + 30, t.p.typ, Math.min(2.2, t.w * 0.55), { rot: -90, anchor: "start" }));
    }
  }
  // Numbers above, destination of each cable once, under its first terminal.
  const gesehen = new Set<string>();
  for (const t of teile) {
    if (!t.w || (t.p.art !== "klemme" && t.p.art !== "einspeisung")) continue;
    const nrs = t.p.belegung.filter((b) => b.etage === "L" && b.nr).map((b) => b.nr).join("/");
    const label = nrs || (t.p.art === "einspeisung" ? t.p.belegung[0]?.nr ?? t.p.belegung[0]?.leiter ?? "" : "");
    const reserve = t.p.herkunft === "reserve";
    if (label) out.push(text(t.x + t.w / 2 + 0.8, oben - 2, label, Math.min(2.6, t.w * 0.55), { rot: -90, color: reserve ? "#6b7280" : "#000000" }));
    const b = t.p.belegung.find((x) => x.abgangId && x.ziel);
    if (b && !gesehen.has(b.abgangId!)) {
      gesehen.add(b.abgangId!);
      const z = b.ziel!.length > 34 ? `${b.ziel!.slice(0, 33)}…` : b.ziel!;
      out.push(text(t.x + t.w / 2 + 0.8, unten + 2, z, Math.min(2.4, t.w * 0.5), { rot: -90, anchor: "end", color: "#374151", data: b.abgangId ? ` data-abgang="${attr(b.abgangId)}"` : "" }));
    } else if (reserve) {
      out.push(text(t.x + t.w / 2 + 0.8, unten + 2, "Reserve", Math.min(2.4, t.w * 0.5), { rot: -90, anchor: "end", color: "#6b7280" }));
    }
  }
  // Busbar sections: a blue band above the numbers.
  const yS = oben - 12;
  let i = 0;
  while (i < teile.length) {
    const s = teile[i].p.abschnitt;
    if (!s) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < teile.length && teile[j + 1].p.abschnitt === s) j++;
    const xa = teile[i].x;
    const xb = teile[j].x + (teile[j].w ?? 0);
    out.push(`<line x1="${n(xa)}" y1="${n(yS)}" x2="${n(xb)}" y2="${n(yS)}" stroke="${N_BLAU}" stroke-width="1"/>`);
    out.push(text(xa, yS - 1.2, s, 2.2, { color: N_BLAU }));
    i = j + 1;
  }
  // Strip name over its first part.
  const titel = piece.teile > 1 ? `${l.name} (${piece.teil}/${piece.teile})` : l.name;
  out.push(text(x0 + piece.xMm, yS - 4.5, titel, 3.5, { bold: true }));
  return unten + 38;
}

/** The Aufbauplan of the page as one SVG body (no <svg> wrapper) with its size in mm. */
export function aufbauBild(page: VerteilerPage, ergebnis: AufbauErgebnis, vorlage: VorlageFn, opts: { selected?: string } = {}): AufbauBild {
  const kz = kennzeichen(page);
  const out: string[] = [];
  const geo: AufbauReiheGeo[] = [];
  const leisten = new Map(ergebnis.klemmen.leisten.map((l) => [l.name, l]));
  const breite = Math.max(200, ...ergebnis.reihen.map((r) => Math.max(r.laengeMm, r.belegtMm))) + 2 * RAND + 20;
  let y0 = RAND;
  const x0 = RAND;

  if (ergebnis.aufbau.gehaeuse) {
    out.push(text(x0, y0 + 5, ergebnis.aufbau.gehaeuse, 5, { bold: true }));
    y0 += 10;
  }

  for (const r of ergebnis.reihen) {
    // Room above the rail: the tallest part's top.
    // Tags of devices without width stack where they stand: room for the highest stack.
    const proStelle = new Map<number, number>();
    for (const p of r.plaetze) if (p.art === "geraet" && p.breiteMm === undefined) proStelle.set(p.xMm, (proStelle.get(p.xMm) ?? 0) + 1);
    const stapelHoehe = Math.max(0, ...proStelle.values());
    let ueber = r.art === "geraete" ? GEHAEUSE_H / 2 + (stapelHoehe ? 6 + stapelHoehe * 4.5 : 0) : KLEMME_H / 2 + 22;
    for (const p of r.plaetze) {
      if (p.art === "geraet") {
        const e = findElement(page, p.elementId);
        const a = e?.templateId ? vorlage(e.templateId)?.verteiler?.ansicht : undefined;
        if (a) ueber = Math.max(ueber, a.h / 2 + 4);
      } else {
        const l = leisten.get(p.leiste);
        for (const t of l?.plaetze.slice(p.von, p.bis) ?? []) {
          const k = t.vorlageId ? vorlage(t.vorlageId)?.klemme : undefined;
          if (k?.ansicht) ueber = Math.max(ueber, (k.schieneMm ?? k.ansicht.h / 2) + 22);
        }
      }
    }
    const kopf = y0;
    out.push(text(x0, kopf + 6, `${reiheName(r)} · ${r.art === "geraete" ? "Geräte" : "Klemmen"} · ${r.te} TE (${mm(r.laengeMm)} mm)`, 4, { bold: true }));
    const y = kopf + TITEL_H + ueber;
    // The rail; beyond its end in red what does not fit.
    out.push(`<rect x="${n(x0)}" y="${n(y - SCHIENE_H / 2)}" width="${n(r.laengeMm)}" height="${SCHIENE_H}" fill="#e5e7eb" stroke="#6b7280" stroke-width="0.3"/>`);
    out.push(`<line x1="${n(x0)}" y1="${n(y - SCHIENE_H / 2 + 4)}" x2="${n(x0 + r.laengeMm)}" y2="${n(y - SCHIENE_H / 2 + 4)}" stroke="#9ca3af" stroke-width="0.2"/><line x1="${n(x0)}" y1="${n(y + SCHIENE_H / 2 - 4)}" x2="${n(x0 + r.laengeMm)}" y2="${n(y + SCHIENE_H / 2 - 4)}" stroke="#9ca3af" stroke-width="0.2"/>`);
    if (r.belegtMm > r.laengeMm) {
      out.push(`<rect x="${n(x0 + r.laengeMm)}" y="${n(y - SCHIENE_H / 2)}" width="${n(r.belegtMm - r.laengeMm)}" height="${SCHIENE_H}" fill="#fecaca" stroke="${ROT}" stroke-width="0.3" stroke-dasharray="1.5 1"/>`);
    }
    let unten = y + SCHIENE_H / 2;
    const geraete: AufbauReiheGeo["geraete"] = [];
    const stapel = new Map<number, number>();
    for (const p of r.plaetze) {
      if (p.art === "geraet") {
        const d = geraeteZeichnen(out, p, x0, y, page, vorlage, kz, opts.selected, stapel);
        geraete.push({ elementId: p.elementId, x1: d.x1, x2: d.x2 });
        unten = Math.max(unten, d.unten);
      } else {
        const l = leisten.get(p.leiste);
        if (l) unten = Math.max(unten, leisteZeichnen(out, p, l, x0, y, vorlage));
      }
    }
    // Free room: a dashed field with TE and mm.
    if (r.freiMm > 0.5) {
      const xf = x0 + r.belegtMm;
      out.push(`<rect x="${n(xf + 0.5)}" y="${n(y - 22.5)}" width="${n(r.freiMm - 1)}" height="45" fill="none" stroke="#059669" stroke-width="0.3" stroke-dasharray="2 1.2" data-frei="${r.index}"/>`);
      const t = r.art === "geraete" ? `frei ${mm(r.freiMm / TE_MM)} TE · ${mm(r.freiMm)} mm` : `frei ${mm(r.freiMm)} mm`;
      out.push(text(xf + r.freiMm / 2, y + 1.5, t, Math.min(3.2, r.freiMm / 8), { anchor: "middle", color: "#059669" }));
    }
    // Dimension line under the row: the rail's length; the overflow in red.
    const ym = unten + 6;
    out.push(`<line x1="${n(x0)}" y1="${n(ym)}" x2="${n(x0 + r.laengeMm)}" y2="${n(ym)}" stroke="#000000" stroke-width="0.2"/>`);
    for (const xx of [x0, x0 + r.laengeMm]) out.push(`<line x1="${n(xx)}" y1="${n(ym - 2)}" x2="${n(xx)}" y2="${n(ym + 2)}" stroke="#000000" stroke-width="0.2"/>`);
    out.push(text(x0 + r.laengeMm / 2, ym - 1, `${mm(r.laengeMm)} mm · ${r.te} TE`, 2.8, { anchor: "middle" }));
    if (r.freiMm < -0.05) out.push(text(x0 + r.laengeMm + 2, ym - 1, `${mm(-r.freiMm)} mm zu viel`, 2.8, { color: ROT, bold: true }));
    else if (r.unbekannt) out.push(text(x0 + r.laengeMm + 2, ym - 1, `${r.unbekannt} ohne Breite`, 2.8, { color: KLAERUNG }));
    geo.push({ index: r.index, art: r.art, y, y1: kopf, y2: ym + 6, x0, geraete });
    y0 = ym + 14;
  }

  if (ergebnis.ohnePlatz.length) {
    const namen = ergebnis.ohnePlatz.map((o) => (o.elementId ? kz.get(o.elementId) ?? o.elementId : `${o.leiste} (${mm(o.breiteMm)} mm)`));
    out.push(text(x0, y0 + 4, `Ohne Platz: ${[...new Set(namen)].join(", ")}`, 3.5, { color: ROT, bold: true }));
    y0 += 10;
  }
  return { breite, hoehe: y0 + RAND, svg: out.join("\n"), reihen: geo };
}

/** Where a device dropped at (x, y) of the drawing would go: the device rail under the pointer
 *  and the device it would stand before (none = at the end). Null outside every device rail. */
export function aufbauZiel(bild: AufbauBild, x: number, y: number, gezogen: string): { reihe: number; vor?: string } | null {
  const r = bild.reihen.find((g) => g.art === "geraete" && y >= g.y1 && y <= g.y2);
  if (!r) return null;
  const vor = r.geraete.filter((g) => g.elementId !== gezogen).find((g) => (g.x1 + g.x2) / 2 > x);
  return { reihe: r.index, vor: vor?.elementId };
}
