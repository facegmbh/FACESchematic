import { useEffect, useMemo, useState } from "react";
import { useSchematicStore, speakerDeviceLookup } from "./store";
import { planSplKey, type PlanSplKey, type SpeakerDeviceInfo } from "./speakerPlacement";
import { acousticsBrandOf, loadSpeakerAcoustics, speakerAcousticsLoaded, type AcousticsBrand } from "./speakerAcousticsData";
import { getTemplateById } from "./templateApi";
import type { DeviceData, FloorplanPage } from "./types";

/**
 * The level map of a (resolved) Simulationsplan for a component: its loudspeakers, the top
 * of its colour scale and the colour key — and the makers' data files fetched on the way.
 *
 * The files arrive on demand. Until they are in, their loudspeakers count as "without
 * data"; when they arrive the hook recomputes, which is the whole reason it exists: the
 * lookup reads a cache React cannot see.
 */
export function useSplKey(page: FloorplanPage): { key: PlanSplKey | null; lookup: (deviceNodeId: string) => SpeakerDeviceInfo | undefined } {
  const nodes = useSchematicStore((s) => s.nodes);
  const customTemplates = useSchematicStore((s) => s.customTemplates);
  const wanted = Boolean(page.simulationOf && page.splMap?.visible);
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    const brands = new Set<AcousticsBrand>();
    for (const symbol of page.symbols) {
      const data = nodes.find((n) => n.id === symbol.deviceNodeId)?.data as DeviceData | undefined;
      if (!data) continue;
      const template = data.templateId ? getTemplateById(data.templateId, customTemplates) : undefined;
      const brand = acousticsBrandOf(template?.manufacturer ?? data.manufacturer);
      if (brand && !speakerAcousticsLoaded(brand)) brands.add(brand);
    }
    if (brands.size === 0) return;
    let live = true;
    void loadSpeakerAcoustics(brands).then(() => { if (live) setLoaded((n) => n + 1); }, () => undefined);
    return () => { live = false; };
  }, [wanted, page.symbols, nodes, customTemplates]);
  const lookup = useMemo(() => {
    void loaded;
    return speakerDeviceLookup({ customTemplates, nodes });
  }, [customTemplates, nodes, loaded]);
  const key = useMemo(() => planSplKey(page, lookup), [page, lookup]);
  return { key, lookup };
}
