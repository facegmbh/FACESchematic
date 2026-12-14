import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useT } from "../i18n";
import {
  categoryLibrary,
  loadSymbolLibrary,
  searchSymbolLibrary,
  SYMBOL_LIBRARIES,
  symbolLibraryUrl,
  symbolLibraryName,
  type SymbolLibraryCategory,
} from "../symbolLibrary";
import { useFaceSession } from "../faceBackend";
import { ladeSymbolFavoriten, toggleSymbolFavorit, useSymbolFavoriten } from "../symbolFavoriten";

/** Drag payload: the id of a library symbol (EN 60617-11, BHE) to put on the plan. */
export const FLOORPLAN_SYMBOL_MIME = "application/x-floorplan-library-symbol";

/** Which ids were toggled away from their default (open or closed), kept across sessions. */
export function useKlappen(storageKey: string): [(id: string) => boolean, (id: string) => void] {
  const [gesetzt, setGesetzt] = useState<ReadonlySet<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(storageKey) ?? "[]") as string[]); } catch { return new Set(); }
  });
  const umschalten = useCallback((id: string) => setGesetzt((alt) => {
    const neu = new Set(alt);
    if (neu.has(id)) neu.delete(id); else neu.add(id);
    try { localStorage.setItem(storageKey, JSON.stringify([...neu])); } catch { /* private mode */ }
    return neu;
  }), [storageKey]);
  return [(id) => gesetzt.has(id), umschalten];
}

/** Heading of a section of the left panel that folds away. */
export function AbschnittKopf({ offen, onToggle, testId, first, children }: { offen: boolean; onToggle: () => void; testId?: string; first?: boolean; children: ReactNode }) {
  return (
    <div className={`px-2 pt-2 pb-1 font-semibold text-[var(--color-text-muted)] uppercase tracking-wider flex items-center gap-1 ${first ? "" : "border-t border-[var(--color-border)]"}`} style={{ fontSize: 9 }}>
      <button className="shrink-0 cursor-pointer hover:text-[var(--color-text)]" aria-expanded={offen} data-testid={testId} onClick={onToggle}>{offen ? "▾" : "▸"}</button>
      <span className="flex items-center gap-1 cursor-pointer" onClick={onToggle}>{children}</span>
    </div>
  );
}

/** What a library is called as a group of the palette. */
const GRUPPEN_NAME: Record<string, string> = { qet: "Electrical", bhe: "Security" };

function Zeile({ id, name }: { id: string; name: string }) {
  const t = useT();
  const favorit = useSymbolFavoriten((s) => s.ids.includes(id));
  return (
    <div
      className="group flex items-center gap-1.5 px-2 py-1 mb-0.5 rounded border cursor-grab bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] hover:border-emerald-400"
      draggable
      data-testid="floorplan-palette-symbol"
      data-symbol-id={id}
      onDragStart={(e) => {
        e.dataTransfer.setData(FLOORPLAN_SYMBOL_MIME, id);
        e.dataTransfer.effectAllowed = "copy";
      }}
      title={name}
    >
      {/* White behind the drawing: the symbols are black line art, also in the dark theme. */}
      <span className="shrink-0 w-6 h-6 rounded bg-white flex items-center justify-center">
        <img src={symbolLibraryUrl(id)} alt="" className="w-5 h-5 object-contain" draggable={false} />
      </span>
      <span className="flex-1 truncate">{name}</span>
      <button
        className={`shrink-0 cursor-pointer ${favorit ? "text-amber-500" : "text-[var(--color-text-muted)] opacity-0 group-hover:opacity-100 focus:opacity-100"}`}
        aria-pressed={favorit}
        data-testid="floorplan-palette-favorit"
        onClick={(e) => { e.stopPropagation(); toggleSymbolFavorit(id); }}
        title={favorit ? t("Remove from favorites") : t("Add to favorites")}
      >
        {favorit ? "★" : "☆"}
      </button>
    </div>
  );
}

/**
 * The symbol palette of the plan's left panel: the standard symbols by chapter, or what the
 * panel's search finds among them. A symbol is dragged onto the sheet; its layer and legend
 * row come by themselves.
 */
export function FloorplanSymbolPalette({ query, offen: abschnittOffen, onToggle }: { query: string; offen: boolean; onToggle: () => void }) {
  const t = useT();
  const [categories, setCategories] = useState<SymbolLibraryCategory[]>([]);
  // Groups and chapters start folded: the palette is a list of headings until one is opened.
  const [istOffen, umschalten] = useKlappen("faceschematic.floorplanPaletteOffen");
  useEffect(() => {
    let alive = true;
    void loadSymbolLibrary().then((c) => { if (alive) setCategories(c); });
    return () => { alive = false; };
  }, []);
  // The favourites belong to whoever is signed in.
  const uid = useFaceSession((s) => s.user?.uid);
  useEffect(() => { void ladeSymbolFavoriten(uid); }, [uid]);
  const favoriten = useSymbolFavoriten((s) => s.ids);
  const hits = useMemo(() => (query.length >= 2 ? searchSymbolLibrary(query, categories, 40) : []), [query, categories]);
  if (categories.length === 0) return null;
  return (
    <div data-testid="floorplan-palette">
      <AbschnittKopf offen={abschnittOffen} onToggle={onToggle} testId="floorplan-palette-toggle">{t("Symbols — drag onto the plan")}</AbschnittKopf>
      {abschnittOffen && (
      <div className="px-1 pb-2">
        {query.length >= 2 ? (
          hits.length === 0
            ? <p className="px-1 text-[var(--color-text-muted)]">{t("No symbol matches the search.")}</p>
            : hits.map((h) => <Zeile key={h.id} id={h.id} name={h.name} />)
        ) : (<>
        {favoriten.length > 0 && (
          <div>
            <button
              className="w-full flex items-center gap-1 px-1 py-1 rounded text-left font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-hover)]"
              aria-expanded={!istOffen("favoriten-zu")}
              data-testid="floorplan-palette-gruppe-favoriten"
              onClick={() => umschalten("favoriten-zu")}
            >
              <span className="shrink-0 text-[var(--color-text-muted)]">{istOffen("favoriten-zu") ? "▸" : "▾"}</span>
              <span className="flex-1 truncate">★ {t("Favorites")}</span>
              <span className="shrink-0 text-[var(--color-text-muted)] font-normal tabular-nums" style={{ fontSize: 10 }}>{favoriten.length}</span>
            </button>
            {!istOffen("favoriten-zu") && favoriten.map((id) => <Zeile key={id} id={id} name={symbolLibraryName(id, categories)} />)}
          </div>
        )}
        {SYMBOL_LIBRARIES.map((lib) => {
          const kapitel = categories.filter((c) => categoryLibrary(c) === lib.key);
          if (kapitel.length === 0) return null;
          const gruppe = `lib:${lib.key}`;
          return (
            <div key={lib.key}>
              <button
                className="w-full flex items-center gap-1 px-1 py-1 rounded text-left font-semibold text-[var(--color-text)] hover:bg-[var(--color-surface-hover)]"
                aria-expanded={istOffen(gruppe)}
                data-testid={`floorplan-palette-gruppe-${lib.key}`}
                title={lib.label}
                onClick={() => umschalten(gruppe)}
              >
                <span className="shrink-0 text-[var(--color-text-muted)]">{istOffen(gruppe) ? "▾" : "▸"}</span>
                <span className="flex-1 truncate">{t(GRUPPEN_NAME[lib.key] ?? lib.label)}</span>
                <span className="shrink-0 text-[var(--color-text-muted)] font-normal tabular-nums" style={{ fontSize: 10 }}>{kapitel.reduce((n, c) => n + c.symbols.length, 0)}</span>
              </button>
              {istOffen(gruppe) && kapitel.map((c) => (
                <div key={c.id} className="pl-3">
                  <button
                    className="w-full flex items-center gap-1 px-1 py-0.5 rounded text-left text-[var(--color-text)] hover:bg-[var(--color-surface-hover)]"
                    aria-expanded={istOffen(c.id)}
                    data-testid="floorplan-palette-kapitel"
                    onClick={() => umschalten(c.id)}
                  >
                    <span className="shrink-0 text-[var(--color-text-muted)]">{istOffen(c.id) ? "▾" : "▸"}</span>
                    <span className="flex-1 truncate">{c.label}</span>
                    <span className="shrink-0 text-[var(--color-text-muted)] tabular-nums" style={{ fontSize: 10 }}>{c.symbols.length}</span>
                  </button>
                  {istOffen(c.id) && c.symbols.map((s) => <Zeile key={s.id} id={s.id} name={s.name} />)}
                </div>
              ))}
            </div>
          );
        })}
        </>)}
      </div>
      )}
    </div>
  );
}
