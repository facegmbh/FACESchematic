import { useRef, useState, type ReactNode } from "react";
import { verschiebeKategorie } from "../symbolFavoriten";

/** The triangle in front of everything that folds: one size and one turn for the whole tool. */
export function Klappdreieck({ offen, className = "" }: { offen: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 leading-none text-[var(--color-text-muted)] transition-transform ${offen ? "rotate-90" : ""} ${className}`}
      style={{ fontSize: 12, width: 12, textAlign: "center" }}
    >
      ▶
    </span>
  );
}

/** Which category is being dragged right now, and in which list. A drag-over cannot read the
 *  payload, so the header that started the drag leaves it here. */
let gezogen: { liste: string; id: string } | undefined;

const SORTIER_MIME = "application/x-floorplan-kategorie";

interface Props {
  offen: boolean;
  onToggle: () => void;
  count?: number;
  testId?: string;
  title?: string;
  /** A chapter inside a group: quieter than the group's own heading. */
  unter?: boolean;
  /** Makes the heading draggable among its siblings: the list's name, this category's id
   *  and the ids of all of them as shown. */
  sortieren?: { liste: string; id: string; geschwister: readonly string[] };
  children: ReactNode;
}

/**
 * Heading of a category that folds — the same row as in the schematic's device library:
 * triangle, name, count. With `sortieren` it is dragged up and down among its siblings; the
 * order is the user's own.
 */
export function KategorieKopf({ offen, onToggle, count, testId, title, unter, sortieren, children }: Props) {
  const [linie, setLinie] = useState<"oben" | "unten" | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const passt = () => !!sortieren && gezogen?.liste === sortieren.liste;
  return (
    <div
      ref={ref}
      className="relative"
      draggable={!!sortieren}
      data-kategorie-id={sortieren?.id}
      onDragStart={sortieren ? (e) => {
        gezogen = { liste: sortieren.liste, id: sortieren.id };
        e.dataTransfer.setData(SORTIER_MIME, sortieren.id);
        e.dataTransfer.effectAllowed = "move";
      } : undefined}
      onDragEnd={() => { gezogen = undefined; setLinie(null); }}
      onDragOver={sortieren ? (e) => {
        if (!passt()) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const r = ref.current!.getBoundingClientRect();
        setLinie(e.clientY < r.top + r.height / 2 ? "oben" : "unten");
      } : undefined}
      onDragLeave={() => setLinie(null)}
      onDrop={sortieren ? (e) => {
        if (!passt()) return;
        e.preventDefault();
        const { id, geschwister } = sortieren;
        const vor = linie === "unten" ? geschwister[geschwister.indexOf(id) + 1] : id;
        verschiebeKategorie(gezogen!.id, vor, geschwister);
        gezogen = undefined;
        setLinie(null);
      } : undefined}
    >
      {linie === "oben" && <div className="absolute top-0 left-1 right-1 h-0.5 bg-blue-500 rounded-full z-10" />}
      <button
        className={`group/cat flex items-center gap-1.5 w-full px-1 py-1 rounded text-left cursor-pointer hover:bg-[var(--color-surface-hover)] ${sortieren ? "active:cursor-grabbing" : ""}`}
        aria-expanded={offen}
        data-testid={testId}
        title={title}
        onClick={onToggle}
      >
        <Klappdreieck offen={offen} />
        <span className={`flex-1 truncate text-[var(--color-text-muted)] group-hover/cat:text-[var(--color-text)] transition-colors ${unter ? "text-[11px]" : "text-[10px] uppercase tracking-wider font-semibold"}`}>
          {children}
        </span>
        {count !== undefined && <span className="shrink-0 text-[10px] text-[var(--color-text-muted)] opacity-60 tabular-nums">{count}</span>}
      </button>
      {linie === "unten" && <div className="absolute bottom-0 left-1 right-1 h-0.5 bg-blue-500 rounded-full z-10" />}
    </div>
  );
}
