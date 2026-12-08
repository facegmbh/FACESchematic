import { useMemo, useRef, useState } from "react";
import { useSchematicStore } from "../store";
import type { VerteilerPage } from "../types";
import { useT } from "../i18n";
import { useAlleVorlagen, type VerteilerAuswahl } from "./VerteilerRenderer";
import { aufbauBerechnen, STANDARD_AUFBAU } from "../verteiler/aufbau";
import { aufbauBild, aufbauZiel } from "../verteiler/aufbauSvg";

interface Props {
  page: VerteilerPage;
  auswahl: VerteilerAuswahl;
  onAuswahl: (a: VerteilerAuswahl) => void;
  /** The page's zoom: 3 = 100 %. The Aufbauplan is drawn in real millimetres at half of it. */
  zoom: number;
  /** Right-click on a device. */
  onMenu?: (e: React.MouseEvent, elementId: string) => void;
}

/**
 * The Aufbauplan (Task 70): the rails of the enclosure with devices and terminal strips in
 * true size. A click selects a device; dragging it onto another place or rail stores that
 * place in `aufbau.platz` — one undo step, the Verteilerplan stays as it is.
 */
export default function VerteilerAufbau({ page, auswahl, onAuswahl, zoom, onMenu }: Props) {
  const t = useT();
  const updatePage = useSchematicStore((s) => s.updateVerteilerPage);
  const vorlagen = useAlleVorlagen();
  const byId = useMemo(() => new Map(vorlagen.filter((v) => v.id).map((v) => [v.id!, v])), [vorlagen]);
  const ergebnis = useMemo(() => aufbauBerechnen(page, vorlagen), [page, vorlagen]);
  const bild = useMemo(() => aufbauBild(page, ergebnis, (id) => byId.get(id), { selected: auswahl.elementId ?? undefined }), [page, ergebnis, byId, auswahl.elementId]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zug = useRef<{ id: string; client: { x: number; y: number } } | null>(null);
  const [marke, setMarke] = useState<{ left: number; top: number; height: number } | null>(null);
  const px = zoom / 2;

  const mm = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };
  const abgangZuElement = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of page.elemente) {
      for (const a of e.abgaenge) m.set(a.id, e.id);
      for (const k of e.kanaele ?? []) for (const a of k.abgaenge) m.set(a.id, e.id);
    }
    return m;
  }, [page]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as Element;
    const el = target.closest("[data-element]")?.getAttribute("data-element");
    const ab = target.closest("[data-abgang]")?.getAttribute("data-abgang");
    const id = el ?? (ab ? abgangZuElement.get(ab) : undefined);
    if (!id) {
      zug.current = null;
      onAuswahl({ elementId: null, notizId: null });
      return;
    }
    zug.current = el ? { id, client: { x: e.clientX, y: e.clientY } } : null;
    if (!el) onAuswahl({ elementId: id, notizId: null });
    else (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const z = zug.current;
    if (!z || Math.hypot(e.clientX - z.client.x, e.clientY - z.client.y) < 4) return;
    const p = mm(e.clientX, e.clientY);
    const ziel = p && aufbauZiel(bild, p.x, p.y, z.id);
    const r = ziel && bild.reihen.find((g) => g.index === ziel.reihe);
    const svg = svgRef.current;
    if (!ziel || !r || !svg) return setMarke(null);
    const vor = ziel.vor ? r.geraete.find((g) => g.elementId === ziel.vor) : undefined;
    const rest = r.geraete.filter((g) => g.elementId !== z.id);
    const x = vor ? vor.x1 : rest.length ? rest[rest.length - 1].x2 : r.x0;
    const box = svg.getBoundingClientRect();
    setMarke({ left: box.left + x * px, top: box.top + (r.y - 50) * px, height: 100 * px });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const z = zug.current;
    zug.current = null;
    setMarke(null);
    if (!z) return;
    const bewegt = Math.hypot(e.clientX - z.client.x, e.clientY - z.client.y) >= 4;
    onAuswahl({ elementId: z.id, notizId: null });
    if (!bewegt) return;
    const p = mm(e.clientX, e.clientY);
    const ziel = p && aufbauZiel(bild, p.x, p.y, z.id);
    if (!ziel) return;
    const a = page.aufbau ?? structuredClone(STANDARD_AUFBAU);
    updatePage(page.id, { aufbau: { ...a, platz: { ...a.platz, [z.id]: ziel.vor ? { reihe: ziel.reihe, vor: ziel.vor } : { reihe: ziel.reihe } } } });
  };

  return (
    <div className="flex-1 overflow-auto bg-neutral-200 select-none" data-testid="verteiler-aufbauplan" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
      onContextMenu={(e) => {
        const target = e.target as Element;
        const el = target.closest("[data-element]")?.getAttribute("data-element");
        const ab = target.closest("[data-abgang]")?.getAttribute("data-abgang");
        const id = el ?? (ab ? abgangZuElement.get(ab) : undefined);
        if (!id || !onMenu) return;
        e.preventDefault();
        onAuswahl({ elementId: id, notizId: null });
        onMenu(e, id);
      }}>
      {!page.aufbau && (
        <div className="m-4 mb-0 text-xs text-[var(--color-text-muted)]">
          {t("Not set up yet: the Aufbauplan proposes 3 device rails and 1 terminal rail of 12 TE.")}
        </div>
      )}
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${bild.breite} ${bild.hoehe}`}
        width={bild.breite * px}
        height={bild.hoehe * px}
        className="block m-4 bg-white shadow"
        aria-label={t("Aufbauplan")}
        dangerouslySetInnerHTML={{ __html: bild.svg }}
      />
      {marke && <div className="fixed pointer-events-none border-l-2 border-amber-500" style={{ left: marke.left, top: marke.top, height: marke.height }} data-testid="aufbau-ziel" />}
    </div>
  );
}
