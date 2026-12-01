import { useEffect, useMemo, useState } from "react";
import { useSchematicStore, speakerDeviceLookup } from "./store";
import { planSplKey, type PlanSplKey, type SpeakerResolver } from "./speakerPlacement";
import { loadSpeakerAcoustics, speakerAcousticsLoaded, type AcousticsBrand } from "./speakerAcousticsData";
import type { FloorplanPage } from "./types";

/**
 * The level map of a (resolved) Simulationsplan for a component: its loudspeakers, the top
 * of its colour scale and the colour key — and the makers' data files fetched on the way.
 *
 * The files arrive on demand. Until they are in, their loudspeakers count as "without
 * data"; when they arrive the hook recomputes, which is the whole reason it exists: the
 * lookup reads a cache React cannot see.
 */
export function useSplKey(page: FloorplanPage): { key: PlanSplKey | null; lookup: SpeakerResolver } {
  const nodes = useSchematicStore((s) => s.nodes);
  const customTemplates = useSchematicStore((s) => s.customTemplates);
  const pages = useSchematicStore((s) => s.pages);
  const wanted = Boolean(page.simulationOf && page.splMap?.visible);
  const [loaded, setLoaded] = useState(0);
  const lookup = useMemo(() => {
    void loaded;
    return speakerDeviceLookup({ customTemplates, nodes, pages });
  }, [customTemplates, nodes, pages, loaded]);
  useEffect(() => {
    if (!wanted) return;
    const brands = new Set<AcousticsBrand>();
    for (const symbol of page.symbols) {
      const brand = lookup(symbol.deviceNodeId ?? "", symbol)?.brand as AcousticsBrand | undefined;
      if (brand && !speakerAcousticsLoaded(brand)) brands.add(brand);
    }
    if (brands.size === 0) return;
    let live = true;
    void loadSpeakerAcoustics(brands).then(() => { if (live) setLoaded((n) => n + 1); }, () => undefined);
    return () => { live = false; };
  }, [wanted, page.symbols, lookup]);
  const key = useMemo(() => planSplKey(page, lookup), [page, lookup]);
  return { key, lookup };
}
