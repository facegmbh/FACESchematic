/**
 * What the planning hints of a Verteiler need from the open project: the symbols on its
 * circuits, the devices of the schematic behind them and the cable lengths measured on the
 * floor plans. The rules themselves (src/verteiler/hinweise.ts) stay free of the store.
 */
import { useMemo } from "react";
import { useSchematicStore } from "./store";
import type { VerteilerPage } from "./types";
import { abgangLaengen } from "./floorplanCables";
import { useKabelKontext } from "./floorplanCableContext";
import { hinweisKontext, type HinweisKontext } from "./verteiler/hinweise";

export function useHinweisKontext(page: VerteilerPage): HinweisKontext {
  const pages = useSchematicStore((s) => s.pages);
  const nodes = useSchematicStore((s) => s.nodes);
  const kabel = useKabelKontext();
  return useMemo(() => hinweisKontext(page, pages, nodes, abgangLaengen(page, kabel)), [page, pages, nodes, kabel]);
}
