/**
 * FACE: the Verteiler commands of the MCP bridge (SPEC-verteiler-mcp.md). Claude reads and
 * builds distribution boards through the same store actions as the editor; every rule
 * (poles behind poles, Kennzeichen, free terminals) stays in src/verteiler/model.ts.
 *
 * Kept apart from src/mcpBridge.ts, which spreads these handlers into its own table.
 */
import { useSchematicStore } from "./store";
import type {
  DeviceTemplate, KnxLinie, VerteilerAbgang, VerteilerAktorKanal, VerteilerAufbau, VerteilerEinspeisung, VerteilerElement,
  VerteilerElementArt, VerteilerKlemme, VerteilerLeitung, VerteilerPage, VerteilerPole, VerteilerReihe,
} from "./types";
import { VERLEGEARTEN } from "./types";
import {
  artWechsel, createVerteilerPage, EINSPEISUNG, elementAendern, elementeHinzufuegen, elementEntfernen, elementVerschieben, findElement,
  kanaeleUebernehmen, kennzeichen, naechsteKlemme, nextId, phasen, phasenZahl, pruefen, REG_ARTEN, unterbaum, VerteilerFehler,
  type Befund, type NeuesElement, type Phase,
} from "./verteiler/model";
import { klemmenAusText, klemmenText, neuerAbgang, VORLAGEN } from "./verteiler/formular";
import { getKnownLibraryTemplates } from "./templateApi";
import { MAX_BATCH_ITEMS } from "./mcp/protocol";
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

// ── Elements ──────────────────────────────────────────────────────────────────────────

export const ARTEN = [
  "sicherung", "ls", "fi", "fils", "sls", "hauptschalter", "spd", "zaehler",
  "schuetz", "aktor", "schalter", "stromstoss", "zeitschalter", "netzteil", "sonstiges",
] as const satisfies readonly VerteilerElementArt[];
export const POLE = ["1P", "1P+N", "2P", "3P", "3P+N", "4P"] as const satisfies readonly VerteilerPole[];
const CHARAKTERISTIK = ["B", "C", "D", "K", "Z", "E", "gL", "gG"] as const;
const FI_TYP = ["A", "F", "B", "B+", "AC"] as const;
const STUFEN = ["A", "P", "?"] as const;
const SYSTEME = ["knx", "shelly", "sonstiges"] as const;
const PHASEN_WAHL = ["L1", "L2", "L3"] as const;

const ART_NAME: Record<VerteilerElementArt, string> = {
  sicherung: "Sicherung", ls: "LS", fi: "FI", fils: "FI/LS", sls: "SLS", hauptschalter: "Hauptschalter", spd: "ÜSS",
  zaehler: "Zähler", schuetz: "Schütz", aktor: "Aktor", schalter: "Schalter", stromstoss: "Stromstoßschalter",
  zeitschalter: "Zeitschaltuhr", netzteil: "Netzteil", sonstiges: "Sonstiges",
};

/** Poles when none are given: those of the editor's "+" buttons for that kind. */
function standardPole(art: VerteilerElementArt): VerteilerPole {
  const v = Object.values(VORLAGEN).find((x) => x.art === art);
  return (v?.pole as VerteilerPole | undefined) ?? "1P";
}

function vorlageFinden(id: string): DeviceTemplate | undefined {
  return [...useSchematicStore.getState().customTemplates, ...getKnownLibraryTemplates()].find((t) => t.id === id);
}

/** An element ref: its id, its Kennzeichen as list_verteiler shows it ("-F3", "F3"), or "einspeisung". */
export function elementAufloesen(page: VerteilerPage, ref: unknown, name = "elementId", erlaubtEinspeisung = false): string {
  if (typeof ref !== "string" || !ref.trim()) fail(`${name} is required: an elementId or Kennzeichen from list_verteiler.`);
  const r = ref.trim();
  if (r === EINSPEISUNG) {
    if (erlaubtEinspeisung) return EINSPEISUNG;
    fail(`${name} cannot be the Einspeisung.`);
  }
  if (findElement(page, r)) return r;
  const kz = r.startsWith("-") ? r : `-${r}`;
  const treffer = [...kennzeichen(page)].filter(([, k]) => k.toLowerCase() === kz.toLowerCase()).map(([id]) => id);
  if (treffer.length === 1) return treffer[0];
  if (treffer.length > 1) fail(`Kennzeichen ${kz} is given twice on this board — use the elementId.`);
  return fail(`No element "${r}" on Verteiler "${page.id}". Call list_verteiler for the ids and Kennzeichen.`);
}

/** "1, N, PE" / "4 5 6" → terminals. Without N or PE named, both are added (as in the editor). */
function klemmenAus(text: string, drei: boolean): VerteilerKlemme[] {
  const teile = text.split(/[,;\s]+/).map((t) => t.trim()).filter(Boolean);
  const n = teile.some((t) => t.toUpperCase() === "N");
  const pe = teile.some((t) => t.toUpperCase() === "PE");
  const nummern = teile.filter((t) => !["N", "PE"].includes(t.toUpperCase()));
  if (nummern.length === 0) fail(`klemmen "${text}" names no terminal number.`);
  return klemmenAusText(nummern.join(", "), drei, n || pe ? { n, pe } : {});
}

/** A cable behind element `e` of `page`: the editor's new cable, with what Claude gave. */
function abgangAus(raw: unknown, name: string, page: VerteilerPage, e: VerteilerElement): Omit<VerteilerAbgang, "id"> {
  const o = obj(raw, name);
  if (!o) fail(`${name} must be an object with at least ziel.`);
  const ziel = str(o.ziel, `${name}.ziel`) ?? "";
  const { id: _leer, ...basis } = neuerAbgang(page, e, ziel);
  void _leer;
  const drei = phasenZahl(e.pole) === 3;
  const leiste = str(o.klemmleiste, `${name}.klemmleiste`);
  const text = str(o.klemmen, `${name}.klemmen`);
  const a: Omit<VerteilerAbgang, "id"> = { ...basis, ziel };
  if (leiste) {
    a.klemmleiste = leiste.startsWith("-") ? leiste : `-${leiste}`;
    const start = Number(naechsteKlemme(page, a.klemmleiste));
    a.klemmen = klemmenAusText((drei ? [start, start + 1, start + 2] : [start]).join(", "), drei);
  }
  if (text) a.klemmen = klemmenAus(text, drei);
  const leitung = leitungAus(o.leitung, `${name}.leitung`);
  if (leitung) a.leitung = leitung;
  const stufe = oneOf(o.stufe, `${name}.stufe`, STUFEN);
  if (stufe) a.stufe = stufe;
  const strom = num(o.betriebsstromA, `${name}.betriebsstromA`, 0, 6300);
  if (strom !== undefined) a.betriebsstromA = strom;
  return a;
}

/** Give `a` an id and hang it on element `elementId` (or its channel `kanal`). */
function abgangAnhaengen(page: VerteilerPage, elementId: string, a: Omit<VerteilerAbgang, "id">, kanal?: string): { page: VerteilerPage; id: string } {
  const id = nextId(page, "ab");
  const neu = { ...a, id };
  const elemente = page.elemente.map((e) => {
    if (e.id !== elementId) return e;
    if (kanal === undefined) return { ...e, abgaenge: [...e.abgaenge, neu] };
    return { ...e, kanaele: (e.kanaele ?? []).map((k) => (k.nr === kanal ? { ...k, abgaenge: [...k.abgaenge, neu] } : k)) };
  });
  return { page: { ...page, elemente }, id };
}

interface ElementEingabe {
  neu: NeuesElement;
  abgaenge: unknown[];
  kanaele: { nr: string; abgaenge: unknown[] }[];
  children: unknown[];
}

function kennwerteAus(v: unknown, name: string): VerteilerElement["kennwerte"] | undefined {
  const o = obj(v, name);
  if (!o) return undefined;
  return given({
    charakteristik: oneOf(o.charakteristik, `${name}.charakteristik`, CHARAKTERISTIK),
    nennstromA: num(o.nennstromA, `${name}.nennstromA`, 0.1, 6300),
    differenzstromMa: num(o.differenzstromMa, `${name}.differenzstromMa`, 1, 3000),
    fiTyp: oneOf(o.fiTyp, `${name}.fiTyp`, FI_TYP),
    text: str(o.text, `${name}.text`),
  });
}

/** The template fields of an element; refused for kinds that are built in. */
function vorlageFelder(templateId: string, art: VerteilerElementArt, name: string): Partial<VerteilerElement> & { kanalNrs?: string[] } {
  if (!REG_ARTEN.has(art)) {
    fail(`${name}: ${ART_NAME[art]} (art ${art}) is a built-in kind of the Verteilerplan and needs no template — leave templateId out and give pole and kennwerte. Templates are only for DIN-rail devices with their own terminals (art ${[...REG_ARTEN].join(", ")}).`);
  }
  const t = vorlageFinden(templateId);
  if (!t) fail(`${name}: no template "${templateId}". Use search_templates.`);
  const spec = t.verteiler;
  if (!spec) fail(`${name}: template "${templateId}" has no terminal layout (verteiler block) — add it with update_device_template, or leave templateId out.`);
  return {
    templateId,
    hersteller: t.manufacturer,
    artikel: t.modelNumber,
    teBreite: spec.teBreite,
    kanalNrs: art === "aktor" && spec.kanaele?.length ? spec.kanaele.map((k) => k.nr) : undefined,
  };
}

export function elementEingabe(raw: unknown, name: string): ElementEingabe {
  const o = obj(raw, name);
  if (!o) fail(`${name} must be an object with at least art.`);
  const art = oneOf(o.art, `${name}.art`, ARTEN);
  if (!art) fail(`${name}.art is required: ${ARTEN.join(", ")}.`);
  const pole = oneOf(o.pole, `${name}.pole`, POLE) ?? standardPole(art);
  const templateId = str(o.templateId, `${name}.templateId`);
  const tpl = templateId ? vorlageFelder(templateId, art, name) : undefined;
  const kanaeleRoh = arr(o.kanaele, `${name}.kanaele`);
  if (kanaeleRoh && art !== "aktor") fail(`${name}.kanaele: only an Aktor (art aktor) has channels.`);
  const kanaele = (kanaeleRoh ?? []).map((k, i) => {
    const ko = obj(k, `${name}.kanaele[${i}]`)!;
    const nr = str(ko.nr, `${name}.kanaele[${i}].nr`);
    if (!nr) fail(`${name}.kanaele[${i}].nr is required, e.g. "A" or "1".`);
    return { nr, bezeichnung: str(ko.bezeichnung, "bezeichnung"), ga: str(ko.ga, "ga"), abgaenge: arr(ko.abgaenge, `${name}.kanaele[${i}].abgaenge`) ?? [] };
  });
  if (tpl?.kanalNrs) {
    const fremd = kanaele.find((k) => !tpl.kanalNrs!.includes(k.nr));
    if (fremd) fail(`${name}: channel "${fremd.nr}" does not exist on ${tpl.hersteller ?? ""} ${tpl.artikel ?? templateId} — its channels are ${tpl.kanalNrs.join(", ")}.`);
  }
  const kanalNrs = tpl?.kanalNrs ?? (kanaele.length ? kanaele.map((k) => k.nr) : undefined);
  const kanalListe: VerteilerAktorKanal[] | undefined = kanalNrs?.map((nr) => {
    const k = kanaele.find((x) => x.nr === nr);
    return { nr, abgaenge: [], ...given({ bezeichnung: k?.bezeichnung, ga: k?.ga }) };
  });
  const { kanalNrs: _k, ...tplFelder } = tpl ?? {};
  void _k;
  const neu: NeuesElement = {
    art,
    pole,
    kennwerte: kennwerteAus(o.kennwerte, `${name}.kennwerte`) ?? {},
    ...given({
      phase: phasenZahl(pole) === 1 ? oneOf(o.phase, `${name}.phase`, PHASEN_WAHL) : undefined,
      system: oneOf(o.system, `${name}.system`, SYSTEME),
      kennzeichen: str(o.kennzeichen, `${name}.kennzeichen`) || undefined,
      bezeichnung: str(o.bezeichnung, `${name}.bezeichnung`),
      hersteller: str(o.hersteller, `${name}.hersteller`),
      artikel: str(o.artikel, `${name}.artikel`),
      teBreite: num(o.teBreite, `${name}.teBreite`, 0.5, 48),
      stufe: oneOf(o.stufe, `${name}.stufe`, STUFEN),
      externalId: str(o.externalId, `${name}.externalId`),
    }),
    ...given(tplFelder),
    ...(kanalListe ? { kanaele: kanalListe } : {}),
  };
  if (o.phase !== undefined && phasenZahl(pole) !== 1) fail(`${name}.phase is only for a single-phase element (pole 1P or 1P+N).`);
  return { neu, abgaenge: arr(o.abgaenge, `${name}.abgaenge`) ?? [], kanaele: kanaele.map((k) => ({ nr: k.nr, abgaenge: k.abgaenge })), children: arr(o.children, `${name}.children`) ?? [] };
}

/** Its cables, in order, each on the next free terminals. */
function abgaengeAnlegen(page: VerteilerPage, elementId: string, ein: ElementEingabe, name: string): VerteilerPage {
  let p = page;
  ein.abgaenge.forEach((raw, i) => {
    const e = findElement(p, elementId)!;
    p = abgangAnhaengen(p, elementId, abgangAus(raw, `${name}.abgaenge[${i}]`, p, e)).page;
  });
  ein.kanaele.forEach((k, ki) => {
    k.abgaenge.forEach((raw, i) => {
      const e = findElement(p, elementId)!;
      p = abgangAnhaengen(p, elementId, abgangAus(raw, `${name}.kanaele[${ki}].abgaenge[${i}]`, p, e), k.nr).page;
    });
  });
  return p;
}

/** A cable as update_verteiler_element takes it: with abgangId the existing cable changes
 *  (and keeps its id, so floor-plan symbols stay linked), without it a new one is made. */
function abgangAendern(raw: unknown, name: string, page: VerteilerPage, e: VerteilerElement, alt: VerteilerAbgang): VerteilerAbgang {
  const o = obj(raw, name)!;
  const a: VerteilerAbgang = { ...alt };
  const ziel = str(o.ziel, `${name}.ziel`);
  if (ziel !== undefined) a.ziel = ziel;
  const drei = phasenZahl(e.pole) === 3;
  const leiste = str(o.klemmleiste, `${name}.klemmleiste`);
  const text = str(o.klemmen, `${name}.klemmen`);
  if (leiste) {
    const norm = leiste.startsWith("-") ? leiste : `-${leiste}`;
    if (norm !== alt.klemmleiste) {
      a.klemmleiste = norm;
      const start = Number(naechsteKlemme(page, norm));
      a.klemmen = klemmenAusText((drei ? [start, start + 1, start + 2] : [start]).join(", "), drei);
    }
  }
  if (text) a.klemmen = klemmenAus(text, drei);
  if (o.leitung === null) delete a.leitung;
  else {
    const leitung = leitungAus(o.leitung, `${name}.leitung`);
    if (leitung) a.leitung = leitung;
  }
  const stufe = oneOf(o.stufe, `${name}.stufe`, STUFEN);
  if (stufe) a.stufe = stufe;
  const strom = num(o.betriebsstromA, `${name}.betriebsstromA`, 0, 6300);
  if (strom !== undefined) a.betriebsstromA = strom;
  return a;
}

function alleAbgaengeVon(e: VerteilerElement): VerteilerAbgang[] {
  return [...e.abgaenge, ...(e.kanaele ?? []).flatMap((k) => k.abgaenge)];
}

/** Replace the cables of the element (`kanal` undefined) or of one channel, in the order given. */
function abgaengeErsetzen(page: VerteilerPage, elementId: string, list: unknown[], name: string, kanal?: string): VerteilerPage {
  const bekannt = new Map(alleAbgaengeVon(findElement(page, elementId)!).map((a) => [a.id, a]));
  const ids = list.map((raw, i) => {
    const id = str(obj(raw, `${name}[${i}]`)?.abgangId, `${name}[${i}].abgangId`);
    if (id && !bekannt.has(id)) fail(`${name}[${i}].abgangId "${id}" is not a cable of this element. Call list_verteiler.`);
    return id;
  });
  const doppelt = ids.find((id, i) => id && ids.indexOf(id) !== i);
  if (doppelt) fail(`${name}: abgangId "${doppelt}" is named twice.`);
  const ziel = (e: VerteilerElement) => (kanal === undefined ? e.abgaenge : (e.kanaele ?? []).find((k) => k.nr === kanal)?.abgaenge ?? []);
  const setzeZiel = (pg: VerteilerPage, abg: VerteilerAbgang[]): VerteilerPage => ({
    ...pg,
    elemente: pg.elemente.map((e) => {
      if (e.id !== elementId) return e;
      if (kanal === undefined) return { ...e, abgaenge: abg };
      return { ...e, kanaele: (e.kanaele ?? []).map((k) => (k.nr === kanal ? { ...k, abgaenge: abg } : k)) };
    }),
  });
  // The old cables go, so their terminals are free; a cable named elsewhere on the element moves here.
  let p = setzeZiel(page, []);
  for (const id of ids) if (id) p = haengen(p, elementId, bekannt.get(id)!, kanal);
  // 1. changed cables, 2. new ones on the next free terminals, 3. the order given.
  list.forEach((raw, i) => {
    const id = ids[i];
    if (id) p = haengen(p, elementId, abgangAendern(raw, `${name}[${i}]`, p, findElement(p, elementId)!, bekannt.get(id)!), kanal);
  });
  const reihenfolge = [...ids];
  list.forEach((raw, i) => {
    if (ids[i]) return;
    const r = abgangAnhaengen(p, elementId, abgangAus(raw, `${name}[${i}]`, p, findElement(p, elementId)!), kanal);
    p = r.page;
    reihenfolge[i] = r.id;
  });
  const jetzt = new Map(ziel(findElement(p, elementId)!).map((a) => [a.id, a]));
  return setzeZiel(p, reihenfolge.map((id) => jetzt.get(id!)!));
}

function haengen(page: VerteilerPage, elementId: string, a: VerteilerAbgang, kanal?: string): VerteilerPage {
  return {
    ...page,
    elemente: page.elemente.map((e) => {
      if (e.id !== elementId) return e;
      // A cable that moved from a channel to the element (or back) leaves its old place.
      const ohne = { ...e, abgaenge: e.abgaenge.filter((x) => x.id !== a.id), kanaele: e.kanaele?.map((k) => ({ ...k, abgaenge: k.abgaenge.filter((x) => x.id !== a.id) })) };
      if (kanal === undefined) return { ...ohne, abgaenge: [...ohne.abgaenge, a] };
      return { ...ohne, kanaele: (ohne.kanaele ?? []).map((k) => (k.nr === kanal ? { ...k, abgaenge: [...k.abgaenge, a] } : k)) };
    }),
  };
}

export type EinfuegeErgebnis =
  | { index: number; ok: true; elementId: string; kennzeichen?: string; children?: EinfuegeErgebnis[] }
  | { index: number; ok: false; error: string };

function zaehlen(list: unknown[]): number {
  return list.reduce<number>((n, raw) => {
    const c = raw && typeof raw === "object" ? (raw as Params).children : undefined;
    return n + 1 + (Array.isArray(c) ? zaehlen(c) : 0);
  }, 0);
}

/** Insert `list` behind `parentId`, each entry on its own: one that is wrong leaves the page as it was. */
function einfuegen(page: VerteilerPage, parentId: string, list: unknown[], index: number | undefined, pfad: string): { page: VerteilerPage; results: EinfuegeErgebnis[] } {
  let p = page;
  let gesetzt = 0;
  const results = list.map((raw, i): EinfuegeErgebnis => {
    const name = `${pfad}[${i}]`;
    const vorher = p;
    try {
      const ein = elementEingabe(raw, name);
      const r = elementeHinzufuegen(p, parentId, [ein.neu], index === undefined ? undefined : index + gesetzt);
      const id = r.ids[0];
      p = abgaengeAnlegen(r.page, id, ein, name);
      gesetzt++;
      if (ein.children.length === 0) return { index: i, ok: true, elementId: id };
      const kinder = einfuegen(p, id, ein.children, undefined, `${name}.children`);
      p = kinder.page;
      return { index: i, ok: true, elementId: id, children: kinder.results };
    } catch (e) {
      p = vorher;
      if (e instanceof VerteilerFehler || e instanceof VerteilerCommandError) return { index: i, ok: false, error: `${name}: ${e.message.replace(`${name}: `, "")}` };
      throw e;
    }
  });
  return { page: p, results };
}

function mitKennzeichen(results: EinfuegeErgebnis[], kz: Map<string, string>): EinfuegeErgebnis[] {
  return results.map((r) => (r.ok ? { ...r, kennzeichen: kz.get(r.elementId), ...(r.children ? { children: mitKennzeichen(r.children, kz) } : {}) } : r));
}

function fehlerZahl(results: EinfuegeErgebnis[]): { ok: number; failed: number } {
  return results.reduce(
    (n, r) => {
      if (!r.ok) return { ...n, failed: n.failed + 1 };
      const c = r.children ? fehlerZahl(r.children) : { ok: 0, failed: 0 };
      return { ok: n.ok + 1 + c.ok, failed: n.failed + c.failed };
    },
    { ok: 0, failed: 0 },
  );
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

  add_verteiler_elements: (params: Params) => {
    const page = requireVerteiler(params.pageId);
    const list = arr(params.elements, "elements");
    if (!list || list.length === 0) fail("elements must be a non-empty array.");
    const anzahl = zaehlen(list);
    if (anzahl > MAX_BATCH_ITEMS) fail(`At most ${MAX_BATCH_ITEMS} elements per call (children included), got ${anzahl}. Split the board into several calls.`);
    const parentId = params.parent === undefined ? EINSPEISUNG : elementAufloesen(page, params.parent, "parent", true);
    const index = num(params.index, "index", 0, 10000);
    let results: EinfuegeErgebnis[] = [];
    const neu = edit(page.id, (p) => {
      const r = einfuegen(p, parentId, list, index, "elements");
      results = r.results;
      return r.page;
    });
    const zahl = fehlerZahl(results);
    return {
      pageId: neu.id,
      added: zahl.ok,
      failed: zahl.failed,
      results: mitKennzeichen(results, kennzeichen(neu)),
      elementCount: neu.elemente.length,
      befunde: pruefen(neu).map(befundSummary),
    };
  },

  update_verteiler_element: (params: Params) => {
    const page = requireVerteiler(params.pageId);
    const id = elementAufloesen(page, params.elementId);
    const neu = edit(page.id, (p0) => {
      let p = p0;
      const e = findElement(p, id)!;
      const art = oneOf(params.art, "art", ARTEN) ?? e.art;
      const pole = oneOf(params.pole, "pole", POLE) ?? e.pole;
      const patch: Partial<VerteilerElement> = art !== e.art ? artWechsel(e, art) : {};
      if (params.pole !== undefined) patch.pole = pole;
      if (params.phase === null) patch.phase = undefined;
      else if (params.phase !== undefined) {
        if (phasenZahl(pole) !== 1) fail("phase is only for a single-phase element (pole 1P or 1P+N).");
        patch.phase = oneOf(params.phase, "phase", PHASEN_WAHL);
      } else if (phasenZahl(pole) !== 1 && e.phase) patch.phase = undefined;
      const kw = kennwerteAus(params.kennwerte, "kennwerte");
      if (kw) patch.kennwerte = kw;
      for (const f of ["bezeichnung", "hersteller", "artikel"] as const) {
        if (params[f] !== undefined) patch[f] = str(params[f], f) || undefined;
      }
      if (params.kennzeichen !== undefined) patch.kennzeichen = str(params.kennzeichen, "kennzeichen") || undefined;
      if (params.system !== undefined) patch.system = params.system === null ? undefined : oneOf(params.system, "system", SYSTEME);
      if (params.stufe !== undefined) patch.stufe = params.stufe === null ? undefined : oneOf(params.stufe, "stufe", STUFEN);
      if (params.teBreite !== undefined) patch.teBreite = params.teBreite === null ? undefined : num(params.teBreite, "teBreite", 0.5, 48);
      if (params.templateId === null) patch.templateId = undefined;
      else if (params.templateId !== undefined) {
        const templateId = str(params.templateId, "templateId");
        if (!templateId) fail("templateId must name a template, or be null to draw the element as a symbol again.");
        const { kanalNrs, ...felder } = vorlageFelder(templateId, art, "templateId");
        Object.assign(patch, felder);
        if (kanalNrs) {
          const { kanaele, uebrig } = kanaeleUebernehmen(patch.kanaele ?? e.kanaele ?? [], kanalNrs);
          patch.kanaele = kanaele;
          if (uebrig.length) patch.abgaenge = [...(patch.abgaenge ?? e.abgaenge), ...uebrig];
        }
      }
      if (Object.keys(patch).length) p = elementAendern(p, id, patch);

      const abg = arr(params.abgaenge, "abgaenge");
      if (abg) p = abgaengeErsetzen(p, id, abg, "abgaenge");
      const kanaele = arr(params.kanaele, "kanaele");
      if (kanaele) {
        const jetzt = findElement(p, id)!;
        if (jetzt.art !== "aktor") fail("kanaele: only an Aktor (art aktor) has channels.");
        kanaele.forEach((raw, i) => {
          const ko = obj(raw, `kanaele[${i}]`)!;
          const nr = str(ko.nr, `kanaele[${i}].nr`);
          if (!nr) fail(`kanaele[${i}].nr is required.`);
          const el = findElement(p, id)!;
          let liste = el.kanaele ?? [];
          if (!liste.some((k) => k.nr === nr)) {
            if (el.templateId) fail(`kanaele[${i}]: channel "${nr}" does not exist on this device — its channels are ${liste.map((k) => k.nr).join(", ")}.`);
            liste = [...liste, { nr, abgaenge: [] }];
          }
          liste = liste.map((k) => (k.nr === nr ? {
            ...k,
            ...(ko.bezeichnung !== undefined ? { bezeichnung: str(ko.bezeichnung, "bezeichnung") || undefined } : {}),
            ...(ko.ga !== undefined ? { ga: str(ko.ga, "ga") || undefined } : {}),
          } : k));
          p = { ...p, elemente: p.elemente.map((x) => (x.id === id ? { ...x, kanaele: liste } : x)) };
          const kabel = arr(ko.abgaenge, `kanaele[${i}].abgaenge`);
          if (kabel) p = abgaengeErsetzen(p, id, kabel, `kanaele[${i}].abgaenge`, nr);
        });
      }

      if (params.parent !== undefined || params.index !== undefined) {
        const parentId = params.parent === undefined ? findElement(p, id)!.parentId : elementAufloesen(p, params.parent, "parent", true);
        if (parentId !== EINSPEISUNG && unterbaum(p, id).has(parentId)) fail("parent cannot be the element itself or something it feeds.");
        p = elementVerschieben(p, id, parentId, num(params.index, "index", 0, 10000));
      }
      if (p === p0) fail("Nothing to change: pass at least one field besides pageId and elementId.");
      return p;
    });
    const ctx: Ctx = { page: neu, kz: kennzeichen(neu), ph: phasen(neu) };
    return {
      pageId: neu.id,
      element: elementSummary(findElement(neu, id)!, ctx),
      befunde: pruefen(neu).map(befundSummary),
    };
  },

  remove_verteiler_element: (params: Params) => {
    const page = requireVerteiler(params.pageId);
    const id = elementAufloesen(page, params.elementId);
    const weg = unterbaum(page, id);
    const kz = kennzeichen(page);
    const abgaenge = page.elemente.filter((e) => weg.has(e.id)).reduce((n, e) => n + alleAbgaengeVon(e).length, 0);
    const neu = edit(page.id, (p) => elementEntfernen(p, id));
    return {
      pageId: neu.id,
      removed: [...weg].map((x) => ({ elementId: x, kennzeichen: kz.get(x) })),
      removedAbgaenge: abgaenge,
      elementCount: neu.elemente.length,
    };
  },

  clear_verteiler: (params: Params) => {
    const page = requireVerteiler(params.pageId);
    const vorher = {
      elements: page.elemente.length,
      knxLinien: page.knxLinien.length,
      notizen: page.notizen.length,
    };
    if (vorher.elements + vorher.knxLinien + vorher.notizen === 0) return { pageId: page.id, removed: vorher, note: "The Verteiler was already empty." };
    const neu = edit(page.id, (p) => ({
      ...p,
      elemente: [],
      knxLinien: [],
      notizen: [],
      layout: {},
      hinweiseAus: undefined,
      aufbau: p.aufbau ? { ...p.aufbau, platz: {} } : undefined,
    }));
    return { pageId: neu.id, removed: vorher, verteiler: verteilerSummary(neu) };
  },
};
