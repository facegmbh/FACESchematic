import { useEffect, useId } from "react";
import { useT } from "../i18n";
import { noteDate, type ReleaseNote } from "../releaseNotes";

const DATE_FORMAT = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function formatDay(id: string): string {
  return DATE_FORMAT.format(new Date(`${noteDate(id)}T00:00:00Z`));
}

/**
 * What changed since the user's last visit, or every note when opened from Help (SPEC-release-notes.md).
 * Same-day releases share one date heading.
 */
export default function WhatsNewDialog({ notes, sinceLastVisit, onClose }: {
  notes: ReleaseNote[];
  /** Opened by itself on start, as opposed to from Help → What's new. */
  sinceLastVisit: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const titleId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const days: { date: string; items: ReleaseNote["items"] }[] = [];
  for (const note of notes) {
    const date = noteDate(note.id);
    const last = days[days.length - 1];
    if (last?.date === date) last.items = [...last.items, ...note.items];
    else days.push({ date, items: [...note.items] });
  }

  return (
    <div
      data-whats-new-dialog
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="rounded-lg shadow-xl w-[560px] max-w-[92vw] max-h-[85vh] flex flex-col"
        style={{ backgroundColor: "var(--color-surface)", color: "var(--color-text)", border: "1px solid var(--color-border)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b" style={{ borderColor: "var(--color-border)" }}>
          <h2 id={titleId} className="text-sm font-semibold" style={{ color: "var(--color-text-heading)" }}>
            {sinceLastVisit ? t("What's new since your last visit") : t("What's new")}
          </h2>
        </div>
        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          {days.map((day) => (
            <section key={day.date}>
              <h3 className="text-xs font-semibold mb-2" style={{ color: "var(--color-text-muted)" }}>
                {formatDay(day.date)}
              </h3>
              <ul className="space-y-2">
                {day.items.map((item, i) => (
                  <li key={i} className="flex gap-2 text-xs leading-relaxed">
                    <span
                      className="shrink-0 w-28 h-fit px-1.5 py-0.5 rounded text-[10px] font-semibold text-center"
                      style={{ backgroundColor: "var(--color-surface-hover)", color: "var(--color-text-heading)" }}
                    >
                      {item.area}
                    </span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="px-5 py-3 flex items-center justify-between gap-2 border-t" style={{ borderColor: "var(--color-border)" }}>
          <span className="text-[11px]" style={{ color: "var(--color-text-muted)" }}>
            {sinceLastVisit ? t("You can find this again under Help → What's new.") : ""}
          </span>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="px-3 py-1.5 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            {t("Got it")}
          </button>
        </div>
      </div>
    </div>
  );
}
