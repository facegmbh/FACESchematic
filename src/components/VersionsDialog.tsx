import { useCallback, useEffect, useId, useState } from "react";
import {
  copyVersion,
  listVersions,
  makeVersionNow,
  renameVersion,
  restoreVersion,
  type VersionSummary,
} from "../drawingVersions";
import { useOdooPresence } from "../faceDrawings";
import { useSchematicStore } from "../store";
import { getLocale, useT } from "../i18n";

/**
 * Versions of the open Odoo drawing (SPEC-zeichnung-versionen.md): newest first, by day, with
 * time, who, why and size. The tab editing the drawing can restore and name; everyone who sees
 * the project can save a version as a drawing of its own.
 */

type T = ReturnType<typeof useT>;
const dateLocale = () => (getLocale() === "de" ? "de-DE" : "en-GB");

// --- pure helpers (tested) --------------------------------------------------------------------

const dayStart = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Versions grouped by local calendar day, newest day first; the order inside stays. */
export function groupByDay(versions: VersionSummary[]): { day: number; items: VersionSummary[] }[] {
  const groups: { day: number; items: VersionSummary[] }[] = [];
  for (const v of [...versions].sort((a, b) => b.createdAt - a.createdAt)) {
    const day = dayStart(v.createdAt);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.items.push(v);
    else groups.push({ day, items: [v] });
  }
  return groups;
}

export function dayHeading(day: number, now: number, t: T): string {
  const today = dayStart(now);
  if (day === today) return t("Today");
  if (day === dayStart(today - 12 * 3600 * 1000)) return t("Yesterday");
  return new Date(day).toLocaleDateString(dateLocale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** Why the point was made, in words. */
export function reasonText(v: VersionSummary, t: T): string {
  switch (v.reason) {
    case "save":
      return t("Saved");
    case "before-action":
      return v.action ? t("Before: {action}", { action: t(v.action) }) : t("Before a big change");
    case "claude":
      return t("Before changes by Claude");
    case "restore":
      return t("Before restoring");
    case "manual":
      return t("Created by hand");
  }
}

export function formatSize(bytes: number): string {
  const n = new Intl.NumberFormat(dateLocale(), { maximumFractionDigits: 1 });
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${n.format(bytes / 1024)} KB`;
  return `${n.format(bytes / 1024 / 1024)} MB`;
}

const timeOf = (ms: number) => new Date(ms).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" });

// --- the list (presentational) -----------------------------------------------------------------

const button = "px-2 py-1 text-[11px] rounded transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default";
const plain = { backgroundColor: "var(--color-surface)", color: "var(--color-text)", border: "1px solid var(--color-border)" };

interface ListProps {
  versions: VersionSummary[];
  /** Whether this tab holds the lock — only then restore and naming work. */
  editing: boolean;
  busy: boolean;
  now: number;
  onRestore: (v: VersionSummary) => void;
  onName: (v: VersionSummary) => void;
  onCopy: (v: VersionSummary) => void;
}

export function VersionsList({ versions, editing, busy, now, onRestore, onName, onCopy }: ListProps) {
  const t = useT();
  const lockHint = t("Only the tab editing this drawing can do this.");
  if (versions.length === 0) {
    return (
      <p className="px-3 py-2 text-xs" style={{ color: "var(--color-text-muted)" }}>
        {t("No versions yet — every save to Odoo makes one.")}
      </p>
    );
  }
  return (
    <div>
      {groupByDay(versions).map((g) => (
        <section key={g.day} aria-label={dayHeading(g.day, now, t)}>
          <h3
            className="sticky top-0 px-3 py-1 text-[11px] font-semibold"
            style={{ backgroundColor: "var(--color-surface-hover)", color: "var(--color-text-muted)" }}
          >
            {dayHeading(g.day, now, t)}
          </h3>
          <ul>
            {g.items.map((v) => (
              <li key={v.id} data-version-id={v.id} className="px-3 py-1.5 flex items-center gap-2 text-xs border-b" style={{ borderColor: "var(--color-border)" }}>
                <span className="tabular-nums w-11 shrink-0">{timeOf(v.createdAt)}</span>
                <span className="flex-1 min-w-0">
                  <span className="block break-words">
                    {v.label ? <strong>{v.label}</strong> : reasonText(v, t)}
                  </span>
                  <span className="block break-words" style={{ color: "var(--color-text-muted)" }}>
                    {[v.label ? reasonText(v, t) : null, v.by, formatSize(v.sizeBytes)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <button
                  type="button"
                  className={`${button} shrink-0`}
                  style={plain}
                  disabled={busy || !editing}
                  title={editing ? t("Load this version into the editor. ⌘Z takes it back; Odoo changes when you save.") : lockHint}
                  data-action="restore"
                  onClick={() => onRestore(v)}
                >
                  {t("Restore")}
                </button>
                <button
                  type="button"
                  className={`${button} shrink-0`}
                  style={plain}
                  disabled={busy || !editing}
                  title={editing ? t("Give this version a name — named versions are never thinned out.") : lockHint}
                  data-action="name"
                  onClick={() => onName(v)}
                >
                  {v.named ? t("Rename") : t("Name::button")}
                </button>
                <button
                  type="button"
                  className={`${button} shrink-0`}
                  style={plain}
                  disabled={busy}
                  title={t("Save this version as a drawing of its own on the same project.")}
                  data-action="copy"
                  onClick={() => onCopy(v)}
                >
                  {t("As new drawing…")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// --- small name prompt, used for naming, copying and "create version now" -----------------------

function NamePrompt({
  title,
  label,
  initial,
  confirm,
  onSubmit,
  onCancel,
}: {
  title: string;
  label: string;
  initial: string;
  confirm: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const titleId = useId();
  const [value, setValue] = useState(initial);
  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center" style={{ backgroundColor: "rgba(0,0,0,0.3)" }}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="rounded-lg shadow-xl w-[380px] max-w-[90vw]"
        style={{ backgroundColor: "var(--color-surface)", color: "var(--color-text)", border: "1px solid var(--color-border)" }}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onCancel();
          }
        }}
      >
        <h2 id={titleId} className="px-5 pt-4 text-sm font-semibold" style={{ color: "var(--color-text-heading)" }}>
          {title}
        </h2>
        <label className="block px-5 py-3 text-xs">
          {label}
          <input
            autoFocus
            value={value}
            maxLength={120}
            onChange={(e) => setValue(e.target.value)}
            className="mt-1 w-full px-2 py-1 rounded text-xs"
            style={plain}
          />
        </label>
        <div className="px-5 py-3 flex justify-end gap-2 border-t" style={{ borderColor: "var(--color-border)" }}>
          <button type="button" className={button} style={plain} onClick={onCancel}>
            {t("Cancel")}
          </button>
          <button type="submit" className={`${button} bg-blue-600 text-white hover:bg-blue-500`}>
            {confirm}
          </button>
        </div>
      </form>
    </div>
  );
}

// --- the dialogs ---------------------------------------------------------------------------------

function Frame({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const t = useT();
  const titleId = useId();
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="rounded-lg shadow-xl w-[720px] max-w-[94vw]"
        style={{ backgroundColor: "var(--color-surface)", color: "var(--color-text)", border: "1px solid var(--color-border)" }}
      >
        <div className="px-5 py-4 border-b" style={{ borderColor: "var(--color-border)" }}>
          <h2 id={titleId} className="text-sm font-semibold" style={{ color: "var(--color-text-heading)" }}>
            {title}
          </h2>
        </div>
        {children}
        <div className="px-5 py-3 flex justify-end border-t" style={{ borderColor: "var(--color-border)" }}>
          <button type="button" className="px-3 py-1.5 text-xs rounded transition-colors cursor-pointer" style={plain} onClick={onClose}>
            {t("Close")}
          </button>
        </div>
      </div>
    </div>
  );
}

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

/** File → "Versions…". */
export default function VersionsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const drawing = useSchematicStore((s) => s.odooDrawing);
  const editing = useOdooPresence((s) => s.role === "editor");
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState<{ kind: "name" | "copy"; version: VersionSummary } | null>(null);

  const reload = useCallback(() => {
    if (!drawing) return;
    listVersions(drawing.drawingId)
      .then((list) => (setVersions(list), setError("")))
      .catch((err: unknown) => setError(errorText(err, t("Versions could not be loaded."))));
  }, [drawing, t]);

  useEffect(reload, [reload]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !prompt) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, prompt]);

  const run = async (fn: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(errorText(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const restore = (v: VersionSummary) =>
    run(async () => {
      await restoreVersion(v.id);
      useSchematicStore.getState().addToast(t("Version restored — ⌘Z takes it back. Odoo changes when you save."), "success");
      onClose();
    }, t("Restoring failed."));

  const name = (v: VersionSummary, label: string) =>
    run(async () => {
      if (!drawing) return;
      const updated = await renameVersion(drawing.drawingId, v.id, label);
      setVersions((list) => list?.map((x) => (x.id === v.id ? updated : x)) ?? null);
    }, t("Naming failed."));

  const copy = (v: VersionSummary, newName: string) =>
    run(async () => {
      if (!drawing) return;
      const d = await copyVersion(drawing.drawingId, v.id, newName);
      useSchematicStore.getState().addToast(t("Saved as new drawing “{name}” on {project}.", { name: d.name, project: drawing.projectName }), "success");
    }, t("Saving as a new drawing failed."));

  if (!drawing) return null;
  return (
    <Frame title={t("Versions of “{name}”", { name: drawing.name })} onClose={onClose}>
      <div className="px-5 py-3 space-y-2">
        {!editing && (
          <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
            {t("You are reading this drawing — restoring and naming are up to the tab editing it. You can save any version as a new drawing.")}
          </p>
        )}
        <div className="max-h-[60vh] overflow-y-auto rounded" style={{ border: "1px solid var(--color-border)" }} aria-busy={versions === null}>
          {versions === null && !error ? (
            <p className="px-3 py-2 text-xs" style={{ color: "var(--color-text-muted)" }}>
              {t("Loading versions…")}
            </p>
          ) : (
            <VersionsList
              versions={versions ?? []}
              editing={editing}
              busy={busy}
              now={Date.now()}
              onRestore={(v) => void restore(v)}
              onName={(v) => setPrompt({ kind: "name", version: v })}
              onCopy={(v) => setPrompt({ kind: "copy", version: v })}
            />
          )}
        </div>
        {error && (
          <p role="alert" className="text-xs text-red-500">
            {error}
          </p>
        )}
      </div>
      {prompt?.kind === "name" && (
        <NamePrompt
          title={t("Name this version")}
          label={t("Name (empty: an automatic point again)")}
          initial={prompt.version.label ?? ""}
          confirm={t("Save")}
          onCancel={() => setPrompt(null)}
          onSubmit={(value) => {
            const v = prompt.version;
            setPrompt(null);
            void name(v, value);
          }}
        />
      )}
      {prompt?.kind === "copy" && (
        <NamePrompt
          title={t("Save version as new drawing")}
          label={t("Name of the new drawing on {project}", { project: drawing.projectName })}
          initial={`${drawing.name} (${new Date(prompt.version.createdAt).toLocaleString(dateLocale(), { dateStyle: "short", timeStyle: "short" })})`}
          confirm={t("Save")}
          onCancel={() => setPrompt(null)}
          onSubmit={(value) => {
            const v = prompt.version;
            setPrompt(null);
            void copy(v, value);
          }}
        />
      )}
    </Frame>
  );
}

/** File → "Create version now…": a named point of the current state. */
export function MakeVersionDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <NamePrompt
      title={t("Create version now")}
      label={t("Name, e.g. “before rebuilding the stage”")}
      initial=""
      confirm={t("Create")}
      onCancel={onClose}
      onSubmit={(label) => {
        onClose();
        const toast = useSchematicStore.getState().addToast;
        makeVersionNow(label)
          .then((r) =>
            toast(
              "created" in r
                ? label.trim()
                  ? t("Version “{name}” created.", { name: label.trim() })
                  : t("Version created.")
                : label.trim()
                  ? t("Nothing changed since the last point — it now carries the name.")
                  : t("Nothing changed since the last point."),
              "success",
            ),
          )
          .catch((err: unknown) => toast(errorText(err, t("Creating the version failed.")), "error"));
      }}
    />
  );
}
