import { useEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import { useSchematicStore, speakerDeviceLookup } from "./store";
import { planSplKey, type PlanSplKey, type SpeakerResolver } from "./speakerPlacement";
import { loadSpeakerAcoustics, speakerAcousticsLoaded, type AcousticsBrand } from "./speakerAcousticsData";
import type { FloorplanPage } from "./types";

/**
 * Held while a loudspeaker is being dragged: the map, its scale and every figure taken from
 * it stay as they were and are worked out once, when the loudspeaker is let go. A drag
 * writes the plan on every mouse move; recomputing the map each time — with phase and
 * reflections several times a second — is what made moving a loudspeaker sluggish.
 */
export const useSplHold = create<{ held: boolean; setHeld: (held: boolean) => void }>((set) => ({
  held: false,
  setHeld: (held) => set((s) => (s.held === held ? s : { held })),
}));

/**
 * Who on this plan is a loudspeaker and what its data says — for the areas drawn on
 * loudspeakers, whose angle is the loudspeaker's. Fetches the makers' data files of the
 * loudspeakers that carry an area; until they are in, those areas count as free.
 */
export function useSpeakerLookup(page: FloorplanPage): SpeakerResolver {
  const nodes = useSchematicStore((s) => s.nodes);
  const customTemplates = useSchematicStore((s) => s.customTemplates);
  const pages = useSchematicStore((s) => s.pages);
  const [loaded, setLoaded] = useState(0);
  const lookup = useMemo(() => {
    void loaded;
    return speakerDeviceLookup({ customTemplates, nodes, pages });
  }, [customTemplates, nodes, pages, loaded]);
  useEffect(() => {
    const brands = new Set<AcousticsBrand>();
    for (const coverage of page.coverages ?? []) {
      const symbol = coverage.symbolId ? page.symbols.find((s) => s.id === coverage.symbolId) : undefined;
      const brand = symbol ? (lookup(symbol.deviceNodeId ?? "", symbol)?.brand as AcousticsBrand | undefined) : undefined;
      if (brand && !speakerAcousticsLoaded(brand)) brands.add(brand);
    }
    if (brands.size === 0) return;
    let live = true;
    void loadSpeakerAcoustics(brands).then(() => { if (live) setLoaded((n) => n + 1); }, () => undefined);
    return () => { live = false; };
  }, [page.coverages, page.symbols, lookup]);
  return lookup;
}

/** The sheet and the panel beside it both ask for the same plan's map; its scale is worked
 *  out once for the two of them. */
const lastKey = new WeakMap<FloorplanPage, { lookup: SpeakerResolver; key: PlanSplKey | null }>();
function sharedSplKey(page: FloorplanPage, lookup: SpeakerResolver): PlanSplKey | null {
  const hit = lastKey.get(page);
  if (hit && hit.lookup === lookup) return hit.key;
  const key = planSplKey(page, lookup);
  lastKey.set(page, { lookup, key });
  return key;
}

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
  // While held, the map is that of the plan as it was when the drag began.
  const held = useSplHold((s) => s.held);
  // The lookup is held with it: it is new with every change to the project, and a drag is
  // nothing but such changes.
  const shown = useRef({ page, lookup });
  if (!held || shown.current.page.id !== page.id) shown.current = { page, lookup };
  const { page: of, lookup: with_ } = shown.current;
  const key = useMemo(() => sharedSplKey(of, with_), [of, with_]);
  return { key, lookup };
}
