import { useMemo } from "react";
import type { VerteilerPage } from "../types";
import { useSchematicStore } from "../store";
import { verteilerBlaetter, type BlattInfo } from "../verteiler/blaetter";
import { layoutVerteiler } from "../verteiler/layout";
import { getKnownLibraryTemplates } from "../templateApi";
import type { DeviceTemplate } from "../types";
import { verteilerBandSvg } from "../verteiler/svg";
import { useT } from "../i18n";

interface Props {
  page: VerteilerPage;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Pixels per millimetre. */
  zoom: number;
}

/** The project's title block feeds the Verteiler's: company, project, address, logo. */
export function useBlattInfo(): BlattInfo {
  const tb = useSchematicStore((s) => s.titleBlock);
  return useMemo(
    () => ({
      firma: tb.company || undefined,
      projekt: tb.showName || undefined,
      adresse: tb.venue || undefined,
      logo: tb.logo || undefined,
      erstelltVon: tb.designer || undefined,
      genehmigtVon: tb.engineer || undefined,
      datum: tb.date || new Date().toISOString().slice(0, 10),
    }),
    [tb],
  );
}

/** Device templates by id — the library and the user's own — for REG devices. */
export function useVorlagen(): (id: string) => DeviceTemplate | undefined {
  const custom = useSchematicStore((s) => s.customTemplates);
  return useMemo(() => {
    const byId = new Map<string, DeviceTemplate>();
    for (const t of [...getKnownLibraryTemplates(), ...custom]) if (t.id) byId.set(t.id, t);
    return (id: string) => byId.get(id);
  }, [custom]);
}

/**
 * The generated plan, sheet by sheet as it will print. The layout is a pure function of the
 * page, so this only draws it; a click on a symbol, its text or one of its terminal strips
 * selects the element.
 */
export default function VerteilerRenderer({ page, selected, onSelect, zoom }: Props) {
  const t = useT();
  const info = useBlattInfo();
  const vorlage = useVorlagen();
  const result = useMemo(() => {
    try {
      return { blaetter: verteilerBlaetter(page, info, layoutVerteiler(page, { vorlage })), error: null as string | null };
    } catch (e) {
      return { blaetter: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [page, info, vorlage]);
  const abgangZuElement = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of page.elemente) {
      for (const a of e.abgaenge) m.set(a.id, e.id);
      for (const k of e.kanaele ?? []) for (const a of k.abgaenge) m.set(a.id, e.id);
    }
    return m;
  }, [page]);
  const svgs = useMemo(
    () => (result.blaetter ?? []).map((b) => verteilerBandSvg(b.inhalt, { selected: selected ?? undefined })),
    [result.blaetter, selected],
  );

  if (!result.blaetter) {
    return (
      <div className="flex-1 p-6 text-xs text-red-700">
        {t("The plan cannot be drawn:")} {result.error}
      </div>
    );
  }

  const onClick = (e: React.MouseEvent) => {
    const el = (e.target as Element).closest("[data-element],[data-abgang]");
    const id = el?.getAttribute("data-element") ?? abgangZuElement.get(el?.getAttribute("data-abgang") ?? "") ?? null;
    onSelect(id && page.elemente.some((x) => x.id === id) ? id : null);
  };

  return (
    <div className="flex-1 overflow-auto bg-neutral-200" data-testid="verteiler-plan" onClick={onClick}>
      {page.elemente.length === 0 && (
        <div className="m-4 text-xs text-[var(--color-text-muted)]">
          {t("Start on the left: add a Vorsicherung or an RCD behind the supply, then the circuits behind it.")}
        </div>
      )}
      {result.blaetter.map((b, i) => (
        <svg
          key={b.nr}
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${b.breite} ${b.hoehe}`}
          width={b.breite * zoom}
          height={b.hoehe * zoom}
          className="block m-4 bg-white shadow cursor-default"
          data-blatt={b.nr}
          aria-label={t("Sheet {n} of {m}", { n: b.nr, m: b.gesamt })}
          dangerouslySetInnerHTML={{ __html: svgs[i] }}
        />
      ))}
    </div>
  );
}
