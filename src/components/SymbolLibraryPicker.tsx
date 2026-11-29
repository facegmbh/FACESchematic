import { useEffect, useMemo, useRef, useState } from "react";
import {
  categoryLibrary,
  loadSymbolLibrary,
  SYMBOL_LIBRARIES,
  searchSymbolLibrary,
  symbolLibraryCategories,
  symbolLibraryInstalled,
  symbolLibraryUrl,
  type SymbolLibraryCategory,
  type SymbolLibraryHit,
  type SymbolLibraryKey,
} from "../symbolLibrary";
import { useT } from "../i18n";

interface Props {
  /** The symbol currently in use, so the dialog opens on it. */
  selectedId?: string;
  onPick: (id: string | undefined) => void;
  onClose: () => void;
}

/**
 * Pick a plan symbol — from the BHE library (security engineering) or EN 60617-11
 * (electrical and telecom installation).
 *
 * Both are a few hundred drawings across a dozen or more chapters, so neither a flat list
 * nor a plain grid is usable: the chapters are how an installer thinks about them
 * ("Einbruchmeldetechnik", "11-13 Steckdosen"), and the search is how anyone who knows the
 * name finds it in one go. A switch narrows to one library; "all" lists both, each under
 * its own heading.
 *
 * Where the BHE library is not installed the dialog says so in one line instead of
 * leaving the reader to wonder — the artwork is member material and does not travel in the
 * repository. EN 60617-11 always ships; its source and licence are named at the foot.
 */
type LibraryFilter = "all" | SymbolLibraryKey;

export default function SymbolLibraryPicker({ selectedId, onPick, onClose }: Props) {
  const t = useT();
  // Startup usually has it by now; asking again costs nothing and covers the case where
  // the dialog is the first thing that needs it.
  const [categories, setCategories] = useState<SymbolLibraryCategory[]>(symbolLibraryCategories);
  useEffect(() => { void loadSymbolLibrary().then(setCategories); }, []);
  const installed = symbolLibraryInstalled(categories);
  const libraries = SYMBOL_LIBRARIES.filter((lib) => symbolLibraryInstalled(categories, lib.key));
  const bheMissing = !symbolLibraryInstalled(categories, "bhe");
  const searchRef = useRef<HTMLInputElement>(null);

  const [library, setLibrary] = useState<LibraryFilter>("all");
  const shownCategories = useMemo(
    () => (library === "all" ? categories : categories.filter((c) => categoryLibrary(c) === library)),
    [categories, library],
  );

  const selectedCategory = useMemo(
    () => categories.find((c) => c.symbols.some((s) => s.id === selectedId)),
    [categories, selectedId],
  );
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState(selectedCategory?.id ?? categories[0]?.id ?? "");
  // The catalogue may arrive after the dialog opened; land on the symbol in use, or the first chapter.
  const activeCategoryId = shownCategories.some((c) => c.id === categoryId)
    ? categoryId
    : (selectedCategory && shownCategories.includes(selectedCategory) ? selectedCategory.id : shownCategories[0]?.id ?? "");

  useEffect(() => {
    const timer = setTimeout(() => searchRef.current?.focus(), 10);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { clearTimeout(timer); document.removeEventListener("keydown", onKey); };
  }, [onClose]);

  const shown: SymbolLibraryHit[] = useMemo(() => {
    if (query.trim()) return searchSymbolLibrary(query, shownCategories);
    const category = shownCategories.find((c) => c.id === activeCategoryId);
    return category ? category.symbols.map((s) => ({ ...s, category })) : [];
  }, [query, activeCategoryId, shownCategories]);

  const symbolCount = shownCategories.reduce((sum, c) => sum + c.symbols.length, 0);
  const showsQet = shownCategories.some((c) => categoryLibrary(c) === "qet");
  const qetDef = SYMBOL_LIBRARIES.find((lib) => lib.key === "qet");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div
        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg shadow-2xl w-[720px] max-w-[95vw] max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        data-testid="symbol-library-picker"
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--color-border)]">
          <span className="text-sm font-semibold text-[var(--color-text-heading)]">{t("Plan symbol")}</span>
          <button onClick={onClose} className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] text-lg leading-none cursor-pointer">×</button>
        </div>

        {!installed ? (
          <div className="px-5 py-8 text-xs text-[var(--color-text-muted)] leading-relaxed">
            <p className="mb-2 text-[var(--color-text)]">{t("No symbol library is installed on this build.")}</p>
            <p>{t("The BHE symbols are not installed on this build: they are BHE member material and not part of the source (tools/bheSymbols.mjs and the symbol CD).")}</p>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 px-5 py-2 border-b border-[var(--color-border)]">
              {libraries.length > 1 && (
                <div className="flex shrink-0 rounded border border-[var(--color-border)] overflow-hidden text-xs" role="group" aria-label={t("Which library to show")}>
                  {(["all", ...libraries.map((lib) => lib.key)] as LibraryFilter[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={library === key}
                      className={`px-2 py-1 cursor-pointer ${
                        library === key
                          ? "bg-emerald-500/15 text-[var(--color-text)]"
                          : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)]"
                      }`}
                      onClick={() => setLibrary(key)}
                    >
                      {key === "all" ? t("All") : SYMBOL_LIBRARIES.find((lib) => lib.key === key)?.short}
                    </button>
                  ))}
                </div>
              )}
              <input
                ref={searchRef}
                className="min-w-0 flex-1 border border-[var(--color-border)] rounded px-2 py-1 text-xs bg-[var(--color-bg)] text-[var(--color-text)] outline-none focus:border-emerald-400"
                placeholder={library === "all" ? t("Search all {n} symbols…", { n: symbolCount }) : t("Search {n} symbols…", { n: symbolCount })}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="flex min-h-0 flex-1">
              <div className="w-[220px] shrink-0 overflow-y-auto border-r border-[var(--color-border)] py-1">
                {SYMBOL_LIBRARIES.map((lib) => {
                  const own = shownCategories.filter((c) => categoryLibrary(c) === lib.key);
                  if (!own.length) return null;
                  return (
                    <div key={lib.key}>
                      {library === "all" && libraries.length > 1 && (
                        <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                          {lib.label}
                        </div>
                      )}
                      {own.map((c) => (
                        <button
                          key={c.id}
                          className={`w-full text-left px-3 py-1.5 text-xs cursor-pointer ${
                            !query.trim() && c.id === activeCategoryId
                              ? "bg-emerald-500/10 text-[var(--color-text)]"
                              : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)]"
                          }`}
                          onClick={() => { setQuery(""); setCategoryId(c.id); }}
                        >
                          {c.no && <span className="text-[var(--color-text-muted)] mr-1.5">{c.no}</span>}
                          {c.label}
                          <span className="float-right text-[var(--color-text-muted)]">{c.symbols.length}</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
                {bheMissing && library !== "qet" && (
                  <p className="px-3 pt-3 text-[10px] leading-snug text-[var(--color-text-muted)]">
                    {t("The BHE symbols are not installed on this build: they are BHE member material and not part of the source (tools/bheSymbols.mjs and the symbol CD).")}
                  </p>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-3">
                {shown.length === 0 ? (
                  <p className="text-xs text-[var(--color-text-muted)] px-1 py-4">{t("Nothing matches that.")}</p>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {shown.map((hit) => (
                      <button
                        key={hit.id}
                        className={`flex flex-col items-center gap-1 rounded border p-2 cursor-pointer ${
                          hit.id === selectedId
                            ? "border-emerald-500 bg-emerald-500/10"
                            : "border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]"
                        }`}
                        onClick={() => { onPick(hit.id); onClose(); }}
                        title={`${`${hit.category.no} ${hit.category.label}`.trim()} · ${hit.name}`}
                      >
                        {/* White behind the drawing: library symbols are black line art, and on
                            a dark theme they would otherwise disappear. */}
                        <span className="flex h-12 w-12 items-center justify-center rounded bg-white">
                          <img src={symbolLibraryUrl(hit.id)} alt="" className="h-10 w-10 object-contain" />
                        </span>
                        <span className="text-[10px] leading-tight text-center text-[var(--color-text)] line-clamp-2">{hit.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-[var(--color-border)]">
          <button
            className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
            onClick={() => { onPick(undefined); onClose(); }}
          >
            {t("No library symbol — use the drawn shape")}
          </button>
          {showsQet && qetDef?.licenseUrl && (
            <a
              href={qetDef.licenseUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-auto text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] underline decoration-dotted"
            >
              {t("EN 60617-11 symbols from QElectroTech, CC-BY 3.0")}
            </a>
          )}
          <button
            className="text-xs px-3 py-1 rounded border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] cursor-pointer"
            onClick={onClose}
          >
            {t("Cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
