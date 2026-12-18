/**
 * FACE: the Verteiler commands of the MCP bridge (SPEC-verteiler-mcp.md). Claude reads and
 * builds distribution boards through the same store actions as the editor; every rule
 * (poles behind poles, Kennzeichen, free terminals) stays in src/verteiler/model.ts.
 *
 * Kept apart from src/mcpBridge.ts, which spreads these handlers into its own table.
 */
import { useSchematicStore } from "./store";
import type { KnxLinie, VerteilerAbgang, VerteilerAufbau, VerteilerEinspeisung, VerteilerElement, VerteilerLeitung, VerteilerPage, VerteilerReihe } from "./types";
import { VERLEGEARTEN } from "./types";
import { createVerteilerPage, EINSPEISUNG, kennzeichen, nextId, phasen, phasenZahl, pruefen, VerteilerFehler, type Befund, type Phase } from "./verteiler/model";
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

// ── Reading the input ─────────────────────────────────────────────────────────────────
// The bridge gets plain JSON; every value is checked here and refused with one sentence.

function fail(msg: string): never {
  throw new VerteilerCommandError(msg);
}

function obj(v: unknown, name: string): Params | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "object" || Array.isArray(v)) fail(`${name} must be an object.`);
  return v as Params;
}

function arr(v: unknown, name: string): unknown[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v)) fail(`${name} must be an array.`);
  return v;
}

function str(v: unknown, name: string): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") fail(`${name} must be a string.`);
  return v.trim();
}

function num(v: unknown, name: string, min: number, max: number): number | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) fail(`${name} must be a number from ${min} to ${max}.`);
  return v;
}

function bool(v: unknown, name: string): boolean | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "boolean") fail(`${name} must be true or false.`);
  return v;
}

function oneOf<T extends string>(v: unknown, name: string, values: readonly T[]): T | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string" || !values.includes(v as T)) fail(`${name} must be one of ${values.join(", ")}.`);
  return v as T;
}

/** Only the keys that were given, so a patch never blanks a field by leaving it out. */
function given<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export const PAPIERE = ["iso-a4", "iso-a3"] as const;
const NETZFORMEN = ["TN-S", "TN-C-S", "TN-C", "TT"] as const;
const EINSPEISUNG_LEITER = ["L1L2L3NPE", "L1L2L3PEN", "L1NPE"] as const;
const KNX_GERAETE = ["netzteil", "ip-router", "linienkoppler", "sonstiges"] as const;
const REIHEN_ARTEN = ["geraete", "klemmen"] as const;

export function leitungAus(v: unknown, name: string): VerteilerLeitung | undefined {
  const o = obj(v, name);
  if (!o) return undefined;
  return given({
    typ: str(o.typ, `${name}.typ`),
    adern: num(o.adern, `${name}.adern`, 1, 61),
    querschnittMm2: num(o.querschnittMm2, `${name}.querschnittMm2`, 0.14, 400),
    laengeM: num(o.laengeM, `${name}.laengeM`, 0, 10000),
    nummer: str(o.nummer, `${name}.nummer`),
    verlegeart: oneOf(o.verlegeart, `${name}.verlegeart`, VERLEGEARTEN),
  });
}

function einspeisungAus(v: unknown, alt: VerteilerEinspeisung): VerteilerEinspeisung | undefined {
  const o = obj(v, "einspeisung");
  if (!o) return undefined;
  const zuleitung = o.zuleitung === null ? undefined : (leitungAus(o.zuleitung, "einspeisung.zuleitung") ?? alt.zuleitung);
  return {
    ...alt,
    ...given({
      netzform: oneOf(o.netzform, "einspeisung.netzform", NETZFORMEN),
      leiter: oneOf(o.leiter, "einspeisung.leiter", EINSPEISUNG_LEITER),
      vorsicherung: str(o.vorsicherung, "einspeisung.vorsicherung"),
    }),
    zuleitung,
  };
}

/** The KNX lines, replaced as a whole; ids are kept where given, new ones are made. */
function knxLinienAus(v: unknown, page: VerteilerPage): KnxLinie[] | undefined {
  const list = arr(v, "knxLinien");
  if (!list) return undefined;
  const taken: string[] = [];
  return list.map((raw, i) => {
    const o = obj(raw, `knxLinien[${i}]`)!;
    const adresse = str(o.adresse, `knxLinien[${i}].adresse`);
    if (!adresse) fail(`knxLinien[${i}].adresse is required, e.g. "1.1".`);
    let id = str(o.id, `knxLinien[${i}].id`);
    if (!id) {
      id = nextId(page, "knx", taken);
      taken.push(id);
    }
    const lid = id;
    const geraete = (arr(o.geraete, `knxLinien[${i}].geraete`) ?? []).map((g, j) => {
      const go = obj(g, `knxLinien[${i}].geraete[${j}]`)!;
      const art = oneOf(go.art, `knxLinien[${i}].geraete[${j}].art`, KNX_GERAETE) ?? "sonstiges";
      return {
        id: str(go.id, "id") || `${lid}-g-${j + 1}`,
        art,
        ...given({
          kennzeichen: str(go.kennzeichen, "kennzeichen"),
          bezeichnung: str(go.bezeichnung, "bezeichnung"),
          pa: str(go.pa, "pa"),
        }),
      };
    });
    return { id: lid, adresse, geraete };
  });
}

/** Enclosure and rails; devices placed by hand (`platz`) stay as they are. */
function aufbauAus(v: unknown, alt: VerteilerAufbau | undefined): VerteilerAufbau | undefined {
  const o = obj(v, "aufbau");
  if (!o) return undefined;
  const basis = alt ?? STANDARD_AUFBAU;
  const reihen = arr(o.reihen, "aufbau.reihen")?.map((r, i): VerteilerReihe => {
    const ro = obj(r, `aufbau.reihen[${i}]`)!;
    const teLaenge = num(ro.teLaenge, `aufbau.reihen[${i}].teLaenge`, 1, 96);
    if (teLaenge === undefined) fail(`aufbau.reihen[${i}].teLaenge is required (rail length in TE).`);
    return { teLaenge, art: oneOf(ro.art, `aufbau.reihen[${i}].art`, REIHEN_ARTEN) ?? "geraete", ...given({ name: str(ro.name, "name") }) };
  });
  if (reihen && reihen.length === 0) fail("aufbau.reihen needs at least one rail.");
  const gehaeuse = o.gehaeuse === null ? undefined : (str(o.gehaeuse, "aufbau.gehaeuse") ?? basis.gehaeuse);
  return {
    ...basis,
    reihen: reihen ?? basis.reihen,
    reserveProzent: num(o.reserveProzent, "aufbau.reserveProzent", 0, 100) ?? basis.reserveProzent,
    gehaeuse,
    platz: basis.platz ?? {},
  };
}

function listenAus(v: unknown): VerteilerPage["listen"] | undefined {
  const o = obj(v, "listen");
  if (!o) return undefined;
  return given({
    stromkreise: bool(o.stromkreise, "listen.stromkreise"),
    klemmen: bool(o.klemmen, "listen.klemmen"),
    kabel: bool(o.kabel, "listen.kabel"),
    aktoren: bool(o.aktoren, "listen.aktoren"),
  });
}

type KopfPatch = Partial<Omit<VerteilerPage, "id" | "type" | "elemente" | "notizen" | "layout">>;

/** The head of a page as create_verteiler and update_verteiler take it. */
function kopfAus(params: Params, page: VerteilerPage): KopfPatch {
  const patch: KopfPatch = given({
    label: str(params.label, "label") || undefined,
    titel: str(params.titel, "titel") || undefined,
    zeichnungsnummer: str(params.zeichnungsnummer, "zeichnungsnummer"),
    erstelltVon: str(params.erstelltVon, "erstelltVon"),
    genehmigtVon: str(params.genehmigtVon, "genehmigtVon"),
    darstellung: oneOf(params.darstellung, "darstellung", ["allpolig", "einpolig"] as const),
    deckblatt: bool(params.deckblatt, "deckblatt"),
    paperId: oneOf(params.paperId, "paperId", PAPIERE),
    einspeisung: einspeisungAus(params.einspeisung, page.einspeisung),
    knxLinien: knxLinienAus(params.knxLinien, page),
    aufbau: aufbauAus(params.aufbau, page.aufbau),
  });
  const listen = listenAus(params.listen);
  if (listen) patch.listen = { ...page.listen, ...listen };
  return patch;
}

/** Run a model edit as one undo step; a VerteilerFehler becomes the command's answer. */
function edit(pageId: string, fn: (p: VerteilerPage) => VerteilerPage): VerteilerPage {
  let fehler: unknown;
  useSchematicStore.getState().editVerteiler(pageId, (p) => {
    try {
      return fn(p);
    } catch (e) {
      fehler = e;
      return p;
    }
  });
  if (fehler) throw fehler instanceof VerteilerFehler || fehler instanceof VerteilerCommandError ? new VerteilerCommandError(fehler.message) : fehler;
  return requireVerteiler(pageId);
}

// ── Handlers ──────────────────────────────────────────────────────────────────────────

export const verteilerHandlers = {
  list_verteiler: (params: Params) => {
    const pages = params.pageId !== undefined ? [requireVerteiler(params.pageId)] : verteilerPages();
    return { pageCount: pages.length, pages: pages.map(verteilerSummary) };
  },

  create_verteiler: (params: Params) => {
    const label = str(params.label, "label");
    if (!label) fail("label is required, e.g. \"UV Küche\".");
    const patch = kopfAus({ ...params, label: undefined }, createVerteilerPage("", label));
    const id = useSchematicStore.getState().addVerteilerPage(label, patch);
    return verteilerSummary(requireVerteiler(id));
  },

  update_verteiler: (params: Params) => {
    const page = requireVerteiler(params.pageId);
    const patch = kopfAus(params, page);
    if (Object.keys(patch).length === 0) fail("Nothing to change: pass at least one field besides pageId.");
    return verteilerSummary(edit(page.id, (p) => ({ ...p, ...patch })));
  },
};
