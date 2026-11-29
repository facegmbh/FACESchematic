import { useMemo } from "react";
import type { VerteilerPage } from "../types";
import { layoutVerteiler } from "../verteiler/layout";
import { verteilerBandSvg } from "../verteiler/svg";
import { useT } from "../i18n";

interface Props {
  page: VerteilerPage;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Pixels per millimetre. */
  zoom: number;
}

/**
 * The generated plan. The layout is a pure function of the page, so this only draws it;
 * a click on a symbol, its text or one of its terminal strips selects the element.
 */
export default function VerteilerRenderer({ page, selected, onSelect, zoom }: Props) {
  const t = useT();
  const result = useMemo(() => {
    try {
      return { band: layoutVerteiler(page), error: null as string | null };
    } catch (e) {
      return { band: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [page]);
  const abgangZuElement = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of page.elemente) {
      for (const a of e.abgaenge) m.set(a.id, e.id);
      for (const k of e.kanaele ?? []) for (const a of k.abgaenge) m.set(a.id, e.id);
    }
    return m;
  }, [page]);
  const svg = useMemo(() => (result.band ? verteilerBandSvg(result.band, { selected: selected ?? undefined }) : ""), [result.band, selected]);

  if (!result.band) {
    return (
      <div className="flex-1 p-6 text-xs text-red-700">
        {t("The plan cannot be drawn:")} {result.error}
      </div>
    );
  }
  const band = result.band;

  const onClick = (e: React.MouseEvent) => {
    const el = (e.target as Element).closest("[data-element],[data-abgang]");
    const id = el?.getAttribute("data-element") ?? abgangZuElement.get(el?.getAttribute("data-abgang") ?? "") ?? null;
    onSelect(id && id !== "einspeisung" ? id : null);
  };

  return (
    <div className="flex-1 overflow-auto bg-neutral-200" data-testid="verteiler-plan">
      {page.elemente.length === 0 && (
        <div className="m-4 text-xs text-[var(--color-text-muted)]">
          {t("Start on the left: add a Vorsicherung or an RCD behind the supply, then the circuits behind it.")}
        </div>
      )}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${band.breite} ${band.hoehe}`}
        width={band.breite * zoom}
        height={band.hoehe * zoom}
        className="block m-4 bg-white shadow cursor-default"
        onClick={onClick}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}
