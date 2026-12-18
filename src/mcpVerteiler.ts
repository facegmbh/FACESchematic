/**
 * FACE: the Verteiler commands of the MCP bridge (SPEC-verteiler-mcp.md). Claude reads and
 * builds distribution boards through the same store actions as the editor; every rule
 * (poles behind poles, Kennzeichen, free terminals) stays in src/verteiler/model.ts.
 *
 * Kept apart from src/mcpBridge.ts, which spreads these handlers into its own table.
 */
import { useSchematicStore } from "./store";
import type { VerteilerAbgang, VerteilerElement, VerteilerPage } from "./types";
import { EINSPEISUNG, kennzeichen, phasen, phasenZahl, pruefen, type Befund, type Phase } from "./verteiler/model";
import { klemmenText } from "./verteiler/formular";
import { leitungText } from "./verteiler/listen";
import { hinweise, hinweisKontext } from "./verteiler/hinweise";
import { verknuepfungsBefunde } from "./verteiler/verbraucher";
import { STANDARD_AUFBAU } from "./verteiler/aufbau";
import { abgangLaengen } from "./floorplanCables";
import { kabelKontextJetzt } from "./floorplanCableContext";

/** Raised inside a handler; the bridge answers ok:false with the message. */
export class VerteilerCommandError extends Error {}

type Params = Record<string, unknown>;

function verteilerPages(): VerteilerPage[] {
  return useSchematicStore.getState().pages.filter((p): p is VerteilerPage => p.type === "verteiler");
}

export function requireVerteiler(pageId: unknown): VerteilerPage {
  if (typeof pageId !== "string" || !pageId) throw new VerteilerCommandError("pageId is required. Call list_verteiler first.");
  const page = verteilerPages().find((p) => p.id === pageId);
  if (!page) throw new VerteilerCommandError(`No Verteiler page found with id "${pageId}". Call list_verteiler first.`);
  return page;
}

// ── Summary ───────────────────────────────────────────────────────────────────────────

const zahl = (n: number) => String(n).replace(".", ",");

/** The protection as an electrician writes it: "B16 A", "40 A / 30 mA / Typ A". */
function schutz(e: VerteilerElement): string | undefined {
  const k = e.kennwerte;
  const strom = `${k.charakteristik ?? ""}${k.nennstromA !== undefined ? zahl(k.nennstromA) : ""}`;
  const teile = [
    strom ? `${strom} A` : "",
    k.differenzstromMa !== undefined ? `${zahl(k.differenzstromMa)} mA` : "",
    k.fiTyp ? `Typ ${k.fiTyp}` : "",
    k.text ?? "",
  ].filter(Boolean);
  return teile.length ? teile.join(" / ") : undefined;
}

function abgangSummary(a: VerteilerAbgang) {
  return {
    abgangId: a.id,
    ziel: a.ziel,
    klemmleiste: a.klemmleiste || undefined,
    klemmen: a.klemmen.map((k) => k.nr.trim() || k.leiter).join(", "),
    phasenKlemmen: klemmenText(a) || undefined,
    leitung: leitungText(a) || undefined,
    laengeM: a.leitung?.laengeM,
    verlegeart: a.leitung?.verlegeart,
    stufe: a.stufe,
  };
}

interface Ctx {
  page: VerteilerPage;
  kz: Map<string, string>;
  ph: Map<string, Phase>;
}

function elementSummary(e: VerteilerElement, ctx: Ctx): Record<string, unknown> {
  return {
    elementId: e.id,
    kennzeichen: ctx.kz.get(e.id) ?? "",
    kennzeichenFest: Boolean(e.kennzeichen?.trim()),
    art: e.art,
    pole: e.pole,
    phase: phasenZahl(e.pole) === 1 ? ctx.ph.get(e.id) : undefined,
    phaseFest: e.phase ? true : undefined,
    schutz: schutz(e),
    kennwerte: e.kennwerte,
    bezeichnung: e.bezeichnung,
    system: e.system,
    templateId: e.templateId,
    hersteller: e.hersteller,
    artikel: e.artikel,
    teBreite: e.teBreite,
    stufe: e.stufe,
    abgaenge: e.abgaenge.map(abgangSummary),
    kanaele: e.kanaele?.map((k) => ({ nr: k.nr, bezeichnung: k.bezeichnung, ga: k.ga, abgaenge: k.abgaenge.map(abgangSummary) })),
    children: ctx.page.elemente.filter((c) => c.parentId === e.id).map((c) => elementSummary(c, ctx)),
  };
}

function befundSummary(b: Befund) {
  return { art: b.art ?? "fehler", text: b.text, elementId: b.elementId, abgangId: b.abgangId, regel: b.regel, detail: b.detail };
}

export function verteilerSummary(page: VerteilerPage) {
  const s = useSchematicStore.getState();
  const ctx: Ctx = { page, kz: kennzeichen(page), ph: phasen(page) };
  const abgangCount = page.elemente.reduce((n, e) => n + e.abgaenge.length + (e.kanaele ?? []).reduce((m, k) => m + k.abgaenge.length, 0), 0);
  const hinweisCtx = hinweisKontext(page, s.pages, s.nodes, abgangLaengen(page, kabelKontextJetzt()));
  const aufbau = page.aufbau ?? STANDARD_AUFBAU;
  return {
    pageId: page.id,
    label: page.label,
    titel: page.titel,
    zeichnungsnummer: page.zeichnungsnummer,
    erstelltVon: page.erstelltVon,
    genehmigtVon: page.genehmigtVon,
    darstellung: page.darstellung,
    deckblatt: page.deckblatt,
    paperId: page.paperId,
    orientation: page.orientation,
    einspeisung: page.einspeisung,
    elementCount: page.elemente.length,
    abgangCount,
    elements: page.elemente.filter((e) => e.parentId === EINSPEISUNG).map((e) => elementSummary(e, ctx)),
    // Elements whose feeder is gone never show in the tree above; pruefen names them.
    knxLinien: page.knxLinien,
    aufbau: {
      gehaeuse: aufbau.gehaeuse,
      reihen: aufbau.reihen,
      reserveProzent: aufbau.reserveProzent,
      standard: !page.aufbau,
      vonHandGesetzt: Object.keys(aufbau.platz).length,
    },
    listen: page.listen ?? {},
    notizCount: page.notizen.length,
    befunde: [...pruefen(page), ...verknuepfungsBefunde(page, s.pages), ...hinweise(page, hinweisCtx)].map(befundSummary),
  };
}

// ── Handlers ──────────────────────────────────────────────────────────────────────────

export const verteilerHandlers = {
  list_verteiler: (params: Params) => {
    const pages = params.pageId !== undefined ? [requireVerteiler(params.pageId)] : verteilerPages();
    return { pageCount: pages.length, pages: pages.map(verteilerSummary) };
  },
};
