import { useEffect, useMemo, useRef, useState } from "react";
import type { VerteilerMenuTarget } from "./VerteilerContextMenu";
import type { DeviceTemplate, VerteilerPage } from "../types";
import { useSchematicStore } from "../store";
import { blattInfoAus, verteilerBlaetter, type BlattInfo, type VerteilerBlatt } from "../verteiler/blaetter";
import { useFaceSession } from "../faceBackend";
import { layoutVerteiler } from "../verteiler/layout";
import { findElement, kinder, VerteilerFehler } from "../verteiler/model";
import { fetchTemplates, getKnownLibraryTemplates } from "../templateApi";
import { verteilerBandSvg } from "../verteiler/svg";
import { folgeBlattZahl } from "../verteiler/aufbauBlaetter";
import { listenBlattZahl } from "../verteiler/listenBlaetter";
import { useT } from "../i18n";

export type VerteilerWerkzeug = "auswahl" | "notiz";

export interface VerteilerAuswahl {
  elementId: string | null;
  notizId: string | null;
}

interface Props {
  page: VerteilerPage;
  auswahl: VerteilerAuswahl;
  onAuswahl: (a: VerteilerAuswahl) => void;
  werkzeug: VerteilerWerkzeug;
  onWerkzeug: (w: VerteilerWerkzeug) => void;
  /** Pixels per millimetre. */
  zoom: number;
  /** Right-click on a device or a note. */
  onMenu?: (e: React.MouseEvent, target: VerteilerMenuTarget) => void;
}

/** The Verteiler's title block fills itself: project title block, company profile, the Odoo
 *  project, who is signed in (blattInfoAus). */
export function useBlattInfo(): BlattInfo {
  const tb = useSchematicStore((s) => s.titleBlock);
  const firma = useSchematicStore((s) => s.companyProfile);
  const odoo = useSchematicStore((s) => s.odooDrawing);
  const zeichnung = useSchematicStore((s) => s.schematicName);
  const user = useFaceSession((s) => s.user);
  return useMemo(
    () => blattInfoAus({ titleBlock: tb, firma, odooProjekt: odoo?.projectName || undefined, zeichnung, angemeldet: user?.name, heute: new Date().toISOString().slice(0, 10) }),
    [tb, firma, odoo?.projectName, zeichnung, user?.name],
  );
}

/** Device templates by id — the library and the user's own — for REG devices. */
/** Counts up once the central library has loaded: a plan opened first (a project from a
 *  file, offline start) is drawn again with the library's terminal layouts then. */
export function useBibliothekStand(): number {
  const [stand, setStand] = useState(0);
  useEffect(() => {
    let aktiv = true;
    fetchTemplates()
      .then(() => aktiv && setStand((n) => n + 1))
      .catch(() => {});
    return () => {
      aktiv = false;
    };
  }, []);
  return stand;
}

/** The templates the plans draw from: central library and the user's own. */
export function useAlleVorlagen(): DeviceTemplate[] {
  const custom = useSchematicStore((s) => s.customTemplates);
  const stand = useBibliothekStand();
  return useMemo(
    () => [...getKnownLibraryTemplates(), ...custom],
    // `stand` counts up when the central library has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [custom, stand],
  );
}

export function useVorlagen(): (id: string) => DeviceTemplate | undefined {
  const custom = useSchematicStore((s) => s.customTemplates);
  const stand = useBibliothekStand();
  return useMemo(() => {
    const byId = new Map<string, DeviceTemplate>();
    for (const t of [...getKnownLibraryTemplates(), ...custom]) if (t.id) byId.set(t.id, t);
    return (id: string) => byId.get(id);
    // `stand` counts up when the central library has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custom, stand]);
}

type Zug =
  | { art: "element"; id: string; start: { x: number; y: number }; client: { x: number; y: number } }
  | { art: "text"; id: string; start: { x: number; y: number }; client: { x: number; y: number } }
  | { art: "notiz"; id: string; start: { x: number; y: number }; client: { x: number; y: number } };

/** Sheet millimetres under a pointer, for the sheet's svg. */
function mm(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
  return { x: p.x, y: p.y };
}

/** Where a dragged circuit would go: before or after the column under the pointer. */
function ziel(page: VerteilerPage, blatt: VerteilerBlatt, x: number, gezogen: string): { parentId: string; index: number; markX: number } | null {
  const spalte = blatt.inhalt.spalten.find((s) => x >= s.x1 && x <= s.x2);
  if (!spalte || spalte.elementId === gezogen) return null;
  const t = findElement(page, spalte.elementId);
  if (!t) return null;
  // Before or after: the symbol of the column is the divide — its label belongs to the left.
  const sym = blatt.inhalt.symbole.find((s) => s.elementId === t.id) ?? blatt.inhalt.ansichten.find((k) => k.elementId === t.id);
  const teiler = sym ? sym.x + 1 : (spalte.x1 + spalte.x2) / 2;
  const nach = x > teiler;
  const geschwister = kinder(page, t.parentId).filter((e) => e.id !== gezogen);
  const i = geschwister.findIndex((e) => e.id === t.id);
  return { parentId: t.parentId, index: nach ? i + 1 : i, markX: nach ? spalte.x2 : spalte.x1 };
}

/**
 * The generated plan, sheet by sheet as it will print. A click selects; dragging a symbol
 * moves the circuit to another place (another group too), dragging a text moves the label,
 * dragging a note moves the note; with the note tool a click puts a note on the sheet. Every
 * change happens on release, as one undo step, and is stored as data (SPEC-verteilerplan.md,
 * „Hand-Änderungen“), so it survives every new circuit.
 */
export default function VerteilerRenderer({ page, auswahl, onAuswahl, werkzeug, onWerkzeug, zoom, onMenu }: Props) {
  const t = useT();
  const info = useBlattInfo();
  const vorlage = useVorlagen();
  const moveElement = useSchematicStore((s) => s.moveVerteilerElement);
  const setLayout = useSchematicStore((s) => s.setVerteilerLayout);
  const addNotiz = useSchematicStore((s) => s.addVerteilerNotiz);
  const updateNotiz = useSchematicStore((s) => s.updateVerteilerNotiz);
  const addToast = useSchematicStore((s) => s.addToast);
  const zug = useRef<Zug | null>(null);
  const [marke, setMarke] = useState<{ left: number; top: number; height: number } | null>(null);
  const [geist, setGeist] = useState<{ left: number; top: number } | null>(null);

  const vorlagen = useAlleVorlagen();
  // The Aufbauplan, Stückliste and list sheets follow in the PDF: "Blatt x / n" counts them here too.
  const folge = useMemo(() => folgeBlattZahl(page, { vorlagen }), [page, vorlagen]);
  const result = useMemo(() => {
    try {
      const band = layoutVerteiler(page, { vorlage });
      return { blaetter: verteilerBlaetter(page, info, band, folge + listenBlattZahl(page, band)), error: null as string | null };
    } catch (e) {
      return { blaetter: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [page, info, vorlage, folge]);
  const abgangZuElement = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of page.elemente) {
      for (const a of e.abgaenge) m.set(a.id, e.id);
      for (const k of e.kanaele ?? []) for (const a of k.abgaenge) m.set(a.id, e.id);
    }
    return m;
  }, [page]);
  const markiert = auswahl.elementId ?? auswahl.notizId ?? undefined;
  const svgs = useMemo(
    () => (result.blaetter ?? []).map((b) => verteilerBandSvg(b.inhalt, { selected: markiert })),
    [result.blaetter, markiert],
  );

  if (!result.blaetter) {
    return (
      <div className="flex-1 p-6 text-xs text-red-700">
        {t("The plan cannot be drawn:")} {result.error}
      </div>
    );
  }
  const blaetter = result.blaetter;
  const planIndex = (b: VerteilerBlatt) => b.nr - (page.deckblatt ? 1 : 0);
  const blattUnter = (clientX: number, clientY: number) => {
    const svg = (document.elementFromPoint(clientX, clientY) as Element | null)?.closest("svg[data-blatt]") as SVGSVGElement | null;
    const b = svg ? blaetter.find((x) => String(x.nr) === svg.getAttribute("data-blatt")) : undefined;
    return svg && b ? { svg, b } : null;
  };

  const tryEdit = (fn: () => void) => {
    try {
      fn();
    } catch (err) {
      if (err instanceof VerteilerFehler) addToast(err.message, "error");
      else throw err;
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const unter = blattUnter(e.clientX, e.clientY);
    if (!unter) return;
    const p = mm(unter.svg, e.clientX, e.clientY);
    const target = e.target as Element;
    if (werkzeug === "notiz") {
      if (unter.b.art !== "plan") return;
      const id = addNotiz(page.id, { blatt: planIndex(unter.b), xMm: Math.round(p.x), yMm: Math.round(p.y), text: t("Note"), rahmen: true });
      onAuswahl({ elementId: null, notizId: id });
      onWerkzeug("auswahl");
      return;
    }
    const notiz = target.closest("[data-notiz]")?.getAttribute("data-notiz");
    const el = target.closest("[data-element],[data-abgang]");
    const elementId = el?.getAttribute("data-element") ?? abgangZuElement.get(el?.getAttribute("data-abgang") ?? "") ?? null;
    const client = { x: e.clientX, y: e.clientY };
    if (notiz) zug.current = { art: "notiz", id: notiz, start: p, client };
    else if (elementId && findElement(page, elementId) && target.closest("[data-text]")) zug.current = { art: "text", id: elementId, start: p, client };
    else if (elementId && findElement(page, elementId)) zug.current = { art: "element", id: elementId, start: p, client };
    else {
      zug.current = null;
      onAuswahl({ elementId: null, notizId: null });
      return;
    }
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const z = zug.current;
    if (!z) return;
    if (Math.hypot(e.clientX - z.client.x, e.clientY - z.client.y) < 4) return;
    if (z.art !== "element") {
      setGeist({ left: e.clientX, top: e.clientY });
      return;
    }
    const unter = blattUnter(e.clientX, e.clientY);
    if (!unter) return setMarke(null);
    const p = mm(unter.svg, e.clientX, e.clientY);
    const zz = ziel(page, unter.b, p.x, z.id);
    if (!zz) return setMarke(null);
    const r = unter.svg.getBoundingClientRect();
    setMarke({ left: r.left + zz.markX * zoom, top: r.top + 20 * zoom, height: 160 * zoom });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const z = zug.current;
    zug.current = null;
    setMarke(null);
    setGeist(null);
    if (!z) return;
    const bewegt = Math.hypot(e.clientX - z.client.x, e.clientY - z.client.y) >= 4;
    if (!bewegt) {
      onAuswahl(z.art === "notiz" ? { elementId: null, notizId: z.id } : { elementId: z.id, notizId: null });
      return;
    }
    const unter = blattUnter(e.clientX, e.clientY);
    if (z.art === "element") {
      if (!unter) return;
      const zz = ziel(page, unter.b, mm(unter.svg, e.clientX, e.clientY).x, z.id);
      if (zz) tryEdit(() => moveElement(page.id, z.id, zz.parentId, zz.index));
      onAuswahl({ elementId: z.id, notizId: null });
      return;
    }
    // Labels and notes move by what the pointer moved, in sheet millimetres.
    const svg = unter?.svg ?? (document.querySelector("svg[data-blatt]") as SVGSVGElement | null);
    if (!svg) return;
    const p = mm(svg, e.clientX, e.clientY);
    const dx = Math.round((p.x - z.start.x) * 2) / 2;
    const dy = Math.round((p.y - z.start.y) * 2) / 2;
    if (z.art === "text") {
      const cur = page.layout.textVersatzMm?.[z.id] ?? { x: 0, y: 0 };
      setLayout(page.id, { textVersatzMm: { ...(page.layout.textVersatzMm ?? {}), [z.id]: { x: cur.x + dx, y: cur.y + dy } } });
      onAuswahl({ elementId: z.id, notizId: null });
    } else {
      const n = page.notizen.find((x) => x.id === z.id);
      if (n) updateNotiz(page.id, z.id, { xMm: n.xMm + dx, yMm: n.yMm + dy });
      onAuswahl({ elementId: null, notizId: z.id });
    }
  };

  return (
    <div
      className={`flex-1 overflow-auto bg-neutral-200 select-none ${werkzeug === "notiz" ? "cursor-crosshair" : ""}`}
      data-testid="verteiler-plan"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onContextMenu={(e) => {
        if (!onMenu) return;
        const target = e.target as Element;
        const notiz = target.closest("[data-notiz]")?.getAttribute("data-notiz");
        const el = target.closest("[data-element],[data-abgang]");
        const elementId = el?.getAttribute("data-element") ?? abgangZuElement.get(el?.getAttribute("data-abgang") ?? "") ?? null;
        if (notiz) {
          e.preventDefault();
          onAuswahl({ elementId: null, notizId: notiz });
          onMenu(e, { kind: "notiz", id: notiz });
        } else if (elementId && findElement(page, elementId)) {
          e.preventDefault();
          onAuswahl({ elementId, notizId: null });
          onMenu(e, { kind: "element", id: elementId });
        }
      }}
    >
      {page.elemente.length === 0 && (
        <div className="m-4 text-xs text-[var(--color-text-muted)]">
          {t("Start on the left: add a Vorsicherung or an RCD behind the supply, then the circuits behind it.")}
        </div>
      )}
      {blaetter.map((b, i) => (
        <svg
          key={b.nr}
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${b.breite} ${b.hoehe}`}
          width={b.breite * zoom}
          height={b.hoehe * zoom}
          className="block m-4 bg-white shadow"
          data-blatt={b.nr}
          aria-label={t("Sheet {n} of {m}", { n: b.nr, m: b.gesamt })}
          dangerouslySetInnerHTML={{ __html: svgs[i] }}
        />
      ))}
      {marke && (
        <div className="fixed pointer-events-none border-l-2 border-amber-500" style={{ left: marke.left, top: marke.top, height: marke.height }} data-testid="verteiler-ziel" />
      )}
      {geist && (
        <div className="fixed pointer-events-none w-6 h-4 -ml-3 -mt-2 border border-dashed border-amber-500 rounded" style={{ left: geist.left, top: geist.top }} />
      )}
    </div>
  );
}
