/**
 * The cable pulling list for the electrician (SPEC-grundriss-kabel.md, "Listen"): one row
 * per cable over every floor plan of the project, with empty boxes to tick on site, and the
 * outgoing cables and field cables that are not drawn on a plan yet.
 */
import { raumAn, raumTitel } from "./raeume";
import type { FloorplanCable } from "./types";
import type { jsPDF } from "jspdf";
import type { FloorplanPage, VerteilerPage } from "./types";
import { bezugKey, kabelZeilen, meterText, spruengeJeBezug, VERLEGUNG_LABELS, type KabelKontext } from "./floorplanCables";
import { kabelnummern, leitungText } from "./verteiler/listen";
import { stromkreise, stromkreisKey, type Stromkreis } from "./verteiler/verbraucher";
import { CAT_KABELTYP, type DatenStrecke } from "./catVerkabelung";
import type { DatenLaenge } from "./catPanels";

type T = (s: string, v?: Record<string, string | number>) => string;

export type ZugGruppierung = "start" | "raum";

export interface ZugZeile {
  nr: string;
  typ: string;
  von: string;
  nach: string;
  /** English label of the way of laying, "" for a cable that is not drawn. */
  verlegung: string;
  laengeM?: number;
  /** A length that is not a number of metres ("50 ft" typed on a connection). */
  laengeText?: string;
  bemerkung: string;
  /** Plan the cable is drawn on, "" when it is on none. */
  plan: string;
  /** Room its far end stands in ("0.03 Küche"), "" when the plan has no room there. */
  raum?: string;
  planId?: string;
  /** Where it starts: the board, the rack — what "group by start" files it under. */
  start: string;
}

/** The data outlets on the patch panels (src/catPanels.ts): a row per connector. */
export interface ZugDaten { strecken: DatenStrecke[]; laengen: Map<string, DatenLaenge> }

export interface ZugSumme { typ: string; meter: number; kabel: number }
export interface ZugGruppe { titel: string; zeilen: ZugZeile[]; summen: ZugSumme[] }
export interface Kabelzugliste { gruppen: ZugGruppe[]; summen: ZugSumme[]; kabel: number }

// Beim Ziehen zählt nur, in welche Verteilung das Kabel läuft – der Automat steht im Stromlaufplan.
const vonAbgang = (k: Stromkreis) => k.verteiler.label;
const ersterTeil = (s: string) => s.split(" · ")[0] || s;

/** The room a drawn cable runs to: where its far end stands, else its near end. */
function raumVonKabel(plan: FloorplanPage, c: FloorplanCable): string {
  const ort = (e: FloorplanCable["nach"]) => (e?.art === "symbol" ? plan.symbols.find((s) => s.id === e.symbolId)?.positionMm : undefined);
  const an = ort(c.nach) ?? ort(c.von) ?? c.punkteMm[c.punkteMm.length - 1];
  const r = an ? raumAn(plan, an) : undefined;
  return r ? raumTitel(r) : "";
}

/** Every row of the list, drawn cables first (plan by plan), then what is not drawn. */
export function kabelzugZeilen(ctx: KabelKontext, t: T, daten?: ZugDaten): ZugZeile[] {
  const out: ZugZeile[] = [];
  // A cable drawn to a data outlet is that outlet's runs: they stand in the list once per
  // connector, under their numbers, not once more as a cable without a name.
  const dosenIds = new Set((daten?.strecken ?? []).map((s) => s.symbolId));
  const kreise = new Map(stromkreise(ctx.pages).map((k) => [stromkreisKey(k.ref), k]));
  const gezeichnet = new Set<string>();
  // The climb over riser points belongs to the cable, not to one of its sections: it goes
  // on the first section the list meets, with the points it runs over in the remark.
  const spruenge = spruengeJeBezug(ctx);
  const sprungDrin = new Set<string>();
  for (const page of ctx.pages) {
    if (page.type !== "floorplan" || (page as FloorplanPage).simulationOf) continue;
    const plan = page as FloorplanPage;
    const zeilen = new Map(kabelZeilen(plan, ctx).map((z) => [z.id, z]));
    for (const c of plan.cables ?? []) {
      const z = zeilen.get(c.id);
      if (!z) continue;
      if (!c.bezug && c.nach?.art === "symbol" && dosenIds.has(c.nach.symbolId)) continue;
      let von = z.von;
      let nach = z.nach;
      let start = z.von;
      const key = c.bezug && !z.tot ? bezugKey(c.bezug) : "";
      const sprung = key && !sprungDrin.has(key) ? spruenge.get(key) : undefined;
      if (sprung) sprungDrin.add(key);
      if (c.bezug && !z.tot) {
        gezeichnet.add(bezugKey(c.bezug));
        if (c.bezug.art === "abgang") {
          const k = kreise.get(stromkreisKey(c.bezug));
          if (k) {
            // An end at the board is named with breaker and terminal strip; a branch keeps its symbol.
            von = c.von?.art === "symbol" || c.von?.art === "steigepunkt" ? von : vonAbgang(k);
            nach = nach || k.abgang.ziel;
            start = k.verteiler.label;
          }
        } else {
          const v = ctx.verbindungen?.get(c.bezug.edgeId);
          if (v) {
            von = v.von || von;
            nach = v.nach || nach;
            start = ersterTeil(v.von);
          }
        }
      }
      out.push({
        nr: z.tot ? "?" : z.nummer,
        typ: z.typ,
        von,
        nach,
        verlegung: VERLEGUNG_LABELS[z.verlegung],
        laengeM: Math.round((z.laenge.gesamtM + (sprung?.m ?? 0)) * 100) / 100,
        bemerkung: [
          z.tot ? t("reference is gone") : "",
          z.laenge.ohneHoehe || sprung?.fehlt ? t("without height") : "",
          sprung?.ueber.length ? t("via {namen}", { namen: sprung.ueber.join(", ") }) : "",
          sprung?.offen.length ? t("ends at {namen}", { namen: sprung.offen.join(", ") }) : "",
        ].filter(Boolean).join(", "),
        plan: plan.label,
        raum: raumVonKabel(plan, c),
        planId: plan.id,
        start: start || "—",
      });
    }
  }
  for (const page of ctx.pages) {
    if (page.type !== "verteiler") continue;
    const nr = kabelnummern(page as VerteilerPage);
    for (const k of stromkreise([page])) {
      if (gezeichnet.has(bezugKey({ art: "abgang", ...k.ref }))) continue;
      out.push({
        nr: nr.get(k.abgang.id) ?? "",
        typ: leitungText(k.abgang),
        von: vonAbgang(k),
        nach: k.abgang.ziel,
        verlegung: "",
        laengeM: k.abgang.leitung?.laengeM,
        bemerkung: t("not on a plan"),
        plan: "",
        start: k.verteiler.label,
      });
    }
  }
  for (const [edgeId, v] of ctx.verbindungen ?? []) {
    if (!v.feld || gezeichnet.has(bezugKey({ art: "verbindung", edgeId }))) continue;
    const m = /^\s*(\d+(?:[.,]\d+)?)\s*m\s*$/i.exec(v.laenge ?? "");
    out.push({
      nr: v.nummer,
      typ: v.typ,
      von: v.von,
      nach: v.nach,
      verlegung: "",
      laengeM: m ? Number(m[1].replace(",", ".")) : undefined,
      laengeText: m ? undefined : v.laenge,
      bemerkung: t("not on a plan"),
      plan: "",
      start: ersterTeil(v.von) || "—",
    });
  }
  for (const s of daten?.strecken ?? []) {
    const l = daten!.laengen.get(s.symbolId);
    out.push({
      nr: s.nummer,
      typ: CAT_KABELTYP,
      von: s.panel,
      nach: s.dose,
      verlegung: "",
      laengeM: l?.m,
      bemerkung: !l ? t("not on a plan") : l.geschaetzt ? t("estimated") : "",
      plan: s.plan,
      raum: s.raum ?? "",
      planId: s.planId,
      start: s.panel,
    });
  }
  return out;
}

function summen(zeilen: ZugZeile[]): ZugSumme[] {
  const m = new Map<string, ZugSumme>();
  for (const z of zeilen) {
    const cur = m.get(z.typ) ?? { typ: z.typ, meter: 0, kabel: 0 };
    m.set(z.typ, { typ: z.typ, meter: cur.meter + (z.laengeM ?? 0), kabel: cur.kabel + 1 });
  }
  return [...m.values()]
    .map((s) => ({ ...s, meter: Math.round(s.meter * 10) / 10 }))
    .sort((a, b) => a.typ.localeCompare(b.typ, "de", { numeric: true }));
}

export interface ZugOptionen {
  gruppierung?: ZugGruppierung;
  /** Only the cables of this plan; what is not drawn is left out then. */
  planId?: string;
  /** Only this cable type. */
  typ?: string;
  daten?: ZugDaten;
}

/** The list grouped by where the cables start or by plan, with metres per type. */
export function kabelzugliste(ctx: KabelKontext, t: T, { gruppierung = "start", planId, typ, daten }: ZugOptionen = {}): Kabelzugliste {
  const zeilen = kabelzugZeilen(ctx, t, daten).filter((z) => (!planId || z.planId === planId) && (typ === undefined || z.typ === typ));
  const gruppen = new Map<string, ZugZeile[]>();
  for (const z of zeilen) {
    const titel = gruppierung === "raum" ? (z.plan ? [z.plan, z.raum].filter(Boolean).join(" · ") : t("not on a plan")) : z.start;
    gruppen.set(titel, [...(gruppen.get(titel) ?? []), z]);
  }
  return {
    gruppen: [...gruppen].map(([titel, rows]) => ({ titel, zeilen: rows, summen: summen(rows) })),
    summen: summen(zeilen),
    kabel: zeilen.length,
  };
}

const laenge = (z: ZugZeile) => (z.laengeM !== undefined ? z.laengeM.toFixed(1).replace(".", ",") : z.laengeText ?? "");
const csvFeld = (s: string) => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export const summeText = (s: ZugSumme[]) => s.filter((x) => x.meter > 0).map((x) => `${x.typ || "—"}: ${meterText(x.meter)}`).join(" · ");

/** CSV for Excel: semicolon, decimal comma, the three tick columns empty. */
export function kabelzuglisteCsv(liste: Kabelzugliste, t: T): string {
  const kopf = ["Group", "No.", "Type", "From", "To", "Laying", "Length (m)", "Remark", "Plan", "pulled", "connected", "tested"].map((s) => t(s));
  const rows: string[][] = [kopf];
  for (const g of liste.gruppen) {
    for (const z of g.zeilen) rows.push([g.titel, z.nr, z.typ, z.von, z.nach, z.verlegung ? t(z.verlegung) : "", laenge(z), z.bemerkung, z.plan, "", "", ""]);
  }
  rows.push([]);
  for (const s of liste.summen) rows.push([t("Total"), "", s.typ, "", "", "", s.meter.toFixed(1).replace(".", ","), `${s.kabel} ×`]);
  return `﻿${rows.map((r) => r.map(csvFeld).join(";")).join("\r\n")}\r\n`;
}

// ── PDF ────────────────────────────────────────────────────────────────────────────────

const RAND = 10;
const ZEILE_H = 6;
const KOPF_H = 14;
const KASTEN = 3;
const MM_TO_PT = 72 / 25.4;

export interface ZugKopf {
  projekt: string;
  datum: string;
  firma?: string;
}

/**
 * Draws the list onto `doc` (A4 landscape, one page already there) and returns the number of
 * pages. Text that does not fit its column is cut with an ellipsis — a row never wraps.
 */
export function zeichneKabelzugliste(doc: jsPDF, liste: Kabelzugliste, kopf: ZugKopf, t: T, font = "Inter"): number {
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  const breit = w - 2 * RAND;
  const haken = [t("pulled"), t("connected"), t("tested")];
  const fest = [18, 40, 0, 0, 20, 16, 26, 15, 16, 15];
  const rest = (breit - fest.reduce((a, b) => a + b, 0)) / 2;
  const spalten = fest.map((b) => b || rest);
  const titel = [t("No."), t("Type"), t("From"), t("To"), t("Laying"), t("Length (m)"), t("Remark"), ...haken];
  const x0 = (i: number) => RAND + spalten.slice(0, i).reduce((a, b) => a + b, 0);
  const pass = (s: string, breite: number) => {
    if (doc.getTextWidth(s) <= breite) return s;
    let cut = s;
    while (cut.length > 1 && doc.getTextWidth(`${cut}…`) > breite) cut = cut.slice(0, -1);
    return `${cut}…`;
  };
  const size = (mm: number, bold = false) => { doc.setFont(font, bold ? "bold" : "normal"); doc.setFontSize(mm * MM_TO_PT); };

  let y = 0;
  let seiten = 1;
  const seitenKopf = () => {
    size(4.2, true);
    doc.setTextColor(17, 17, 17);
    doc.text(t("Cable pulling list"), RAND, RAND + 4);
    size(2.8);
    doc.text([kopf.projekt, kopf.firma ?? ""].filter(Boolean).join(" · "), RAND, RAND + 9);
    doc.text(kopf.datum, w - RAND, RAND + 4, { align: "right" });
    y = RAND + KOPF_H;
    doc.setFillColor(229, 231, 235);
    doc.rect(RAND, y, breit, ZEILE_H, "F");
    size(2.6, true);
    titel.forEach((s, i) => {
      const mitte = i >= 7;
      doc.text(pass(s, spalten[i] - 2), mitte ? x0(i) + spalten[i] / 2 : i === 5 ? x0(i) + spalten[i] - 1 : x0(i) + 1, y + ZEILE_H / 2, { baseline: "middle", align: mitte ? "center" : i === 5 ? "right" : "left" });
    });
    y += ZEILE_H;
  };
  const platz = (hoehe: number) => {
    if (y + hoehe <= h - RAND - 6) return;
    doc.addPage();
    seiten += 1;
    seitenKopf();
  };
  seitenKopf();
  doc.setDrawColor(156, 163, 175);
  doc.setLineWidth(0.15);

  for (const g of liste.gruppen) {
    platz(ZEILE_H * 3);
    doc.setFillColor(243, 244, 246);
    doc.rect(RAND, y, breit, ZEILE_H, "F");
    size(2.8, true);
    doc.setTextColor(17, 17, 17);
    doc.text(pass(g.titel, breit - 2), RAND + 1, y + ZEILE_H / 2, { baseline: "middle" });
    y += ZEILE_H;
    for (const z of g.zeilen) {
      platz(ZEILE_H);
      size(2.6);
      doc.setTextColor(z.bemerkung ? 90 : 17, z.bemerkung ? 90 : 17, z.bemerkung ? 90 : 17);
      const zellen = [z.nr, z.typ, z.von, z.nach, z.verlegung ? t(z.verlegung) : "", laenge(z), z.bemerkung];
      zellen.forEach((s, i) => {
        if (!s) return;
        doc.text(pass(s, spalten[i] - 2), i === 5 ? x0(i) + spalten[i] - 1 : x0(i) + 1, y + ZEILE_H / 2, { baseline: "middle", align: i === 5 ? "right" : "left" });
      });
      doc.setDrawColor(55, 65, 81);
      doc.setLineWidth(0.25);
      for (let i = 7; i < 10; i++) doc.rect(x0(i) + spalten[i] / 2 - KASTEN / 2, y + (ZEILE_H - KASTEN) / 2, KASTEN, KASTEN, "S");
      doc.setDrawColor(209, 213, 219);
      doc.setLineWidth(0.15);
      doc.line(RAND, y + ZEILE_H, RAND + breit, y + ZEILE_H);
      y += ZEILE_H;
    }
    const sum = summeText(g.summen);
    if (sum) {
      platz(ZEILE_H);
      size(2.5, true);
      doc.setTextColor(55, 65, 81);
      doc.text(pass(`${t("Sum")} ${g.titel} — ${sum}`, breit - 2), RAND + 1, y + ZEILE_H / 2, { baseline: "middle" });
      y += ZEILE_H;
    }
    y += 2;
  }

  if (liste.summen.length > 0) {
    platz(ZEILE_H * (liste.summen.length + 2));
    y += 2;
    size(3, true);
    doc.setTextColor(17, 17, 17);
    doc.text(t("Total per cable type (order quantity)"), RAND, y + ZEILE_H / 2, { baseline: "middle" });
    y += ZEILE_H;
    for (const s of liste.summen) {
      size(2.6);
      doc.text(pass(s.typ || "—", 78), RAND + 1, y + ZEILE_H / 2, { baseline: "middle" });
      doc.text(`${s.kabel} ×`, RAND + 95, y + ZEILE_H / 2, { baseline: "middle", align: "right" });
      doc.text(s.meter > 0 ? meterText(s.meter) : "", RAND + 120, y + ZEILE_H / 2, { baseline: "middle", align: "right" });
      doc.line(RAND, y + ZEILE_H, RAND + 120, y + ZEILE_H);
      y += ZEILE_H;
    }
  }

  for (let i = 1; i <= seiten; i++) {
    doc.setPage(i);
    size(2.4);
    doc.setTextColor(107, 114, 128);
    doc.text(`${i} / ${seiten}`, w - RAND, h - RAND + 3, { align: "right" });
  }
  return seiten;
}
