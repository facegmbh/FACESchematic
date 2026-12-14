import { useEffect, useId, useState } from "react";
import { ablageSchluessel, searchOdooProjects, type ProjectSummary } from "../faceDrawings";
import { useT } from "../i18n";

interface Props {
  /** ablageSchluessel of the chosen project or quote. */
  selectedKey: string | null;
  onSelect: (project: ProjectSummary) => void;
}

const SEARCH_DELAY_MS = 250;

/** Search box plus result list of Odoo projects — and quotes, where Odoo takes drawings there
 *  (name or customer). Newest first when empty. */
export default function OdooProjectPicker({ selectedKey, onSelect }: Props) {
  const t = useT();
  const inputId = useId();
  const [query, setQuery] = useState("");
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      searchOdooProjects(query)
        .then((list) => {
          if (cancelled) return;
          setProjects(list);
          setError("");
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err.message : t("Projects could not be loaded."));
        });
    }, query ? SEARCH_DELAY_MS : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, t]);

  return (
    <div>
      <label htmlFor={inputId} className="block text-xs font-medium mb-1">
        {t("Project or quote")}
      </label>
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("Project, quote or customer, e.g. FACE/26/10/560")}
        className="w-full px-3 py-2 text-xs rounded"
        style={{ backgroundColor: "var(--color-bg)", color: "var(--color-text)", border: "1px solid var(--color-border)" }}
        autoFocus
      />
      <div
        className="mt-2 max-h-48 overflow-y-auto rounded"
        style={{ border: "1px solid var(--color-border)" }}
        aria-busy={projects === null}
      >
        {error ? (
          <p role="alert" className="px-3 py-2 text-xs text-red-500">
            {error}
          </p>
        ) : projects === null ? (
          <p className="px-3 py-2 text-xs" style={{ color: "var(--color-text-muted)" }}>
            {t("Loading projects…")}
          </p>
        ) : projects.length === 0 ? (
          <p className="px-3 py-2 text-xs" style={{ color: "var(--color-text-muted)" }}>
            {t("No project found.")}
          </p>
        ) : (
          <ul>
            {projects.map((p) => {
              const selected = ablageSchluessel(p) === selectedKey;
              return (
              <li key={ablageSchluessel(p)}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(p)}
                  className={`w-full text-left px-3 py-1.5 text-xs cursor-pointer transition-colors border-l-2 ${
                    selected
                      ? "bg-[var(--color-surface-hover)] border-blue-600"
                      : "border-transparent hover:bg-[var(--color-surface-hover)]"
                  }`}
                >
                  <span className={`flex items-center gap-1.5 truncate ${selected ? "font-semibold" : "font-medium"}`}>
                    {p.model === "sale.order" && (
                      <span className="shrink-0 px-1 rounded text-[9px] uppercase tracking-wide bg-amber-100 text-amber-800">{t("Quote")}</span>
                    )}
                    <span className="truncate">{p.name}</span>
                  </span>
                  {p.customer && <span className="block truncate text-[var(--color-text-muted)]">{p.customer}</span>}
                </button>
              </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
