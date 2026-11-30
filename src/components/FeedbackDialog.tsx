import { useEffect, useId, useMemo, useState } from "react";
import { FaceApiError, useFaceSession } from "../faceBackend";
import {
  closeFeedback,
  feedbackContext,
  listFeedback,
  openFeedback,
  recentErrors,
  sendFeedback,
  useFeedback,
  type FeedbackKind,
  type FeedbackTicket,
} from "../feedback";
import { useSchematicStore } from "../store";
import { getLocale, useT } from "../i18n";
import { formatOdooDate } from "./OdooOpenDialog";

const SUBJECT_MIN = 3;
const SUBJECT_MAX = 120;

const inputStyle = { backgroundColor: "var(--color-bg)", color: "var(--color-text)", border: "1px solid var(--color-border)" };
const secondary = "px-3 py-1.5 text-xs rounded transition-colors cursor-pointer";

/**
 * Report a bug or a wish, see what one has reported (SPEC-feedback.md). Mounted in the FACE
 * build only. Everything goes to the Odoo helpdesk team "Intern" under the reporter's name.
 */
export default function FeedbackDialog() {
  const view = useFeedback((s) => s.view);
  if (!view) return null;
  return (
    <div
      data-feedback-dialog
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      onClick={closeFeedback}
    >
      {view === "list" ? <MyReports /> : view === "sent" ? <Sent /> : <ReportForm />}
    </div>
  );
}

function Frame({ titleId, title, children, footer, onSubmit }: {
  titleId: string;
  title: string;
  children: React.ReactNode;
  footer: React.ReactNode;
  onSubmit?: (e: React.FormEvent) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeFeedback(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onSubmit={onSubmit ?? ((e) => e.preventDefault())}
      className="rounded-lg shadow-xl w-[520px] max-w-[92vw] max-h-[90vh] flex flex-col"
      style={{ backgroundColor: "var(--color-surface)", color: "var(--color-text)", border: "1px solid var(--color-border)" }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-5 py-4 border-b" style={{ borderColor: "var(--color-border)" }}>
        <h2 id={titleId} className="text-sm font-semibold" style={{ color: "var(--color-text-heading)" }}>{title}</h2>
      </div>
      <div className="px-5 py-4 space-y-3 overflow-y-auto">{children}</div>
      <div className="px-5 py-3 flex justify-end gap-2 border-t" style={{ borderColor: "var(--color-border)" }}>{footer}</div>
    </form>
  );
}

function ReportForm() {
  const t = useT();
  const titleId = useId();
  const subjectId = useId();
  const descriptionId = useId();
  const { kind, subject, description, attach, screenshot, shotFailed } = useFeedback();
  const set = useFeedback.setState;
  const pages = useSchematicStore((s) => s.pages);
  const activePage = useSchematicStore((s) => s.activePage);
  const schematicName = useSchematicStore((s) => s.schematicName);
  const addToast = useSchematicStore((s) => s.addToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const context = useMemo(() => {
    const page = pages.find((p) => p.id === activePage) as { type?: string; label?: string } | undefined;
    return feedbackContext({
      version: `${__APP_VERSION__}${typeof __BUILD_HASH__ === "string" && __BUILD_HASH__ ? ` (${__BUILD_HASH__})` : ""}`,
      // The schematic itself is no entry in `pages`; it goes by the drawing's name.
      page: page ? { type: page.type ?? "schematic", label: page.label ?? "" } : { type: "schematic", label: schematicName },
      userAgent: navigator.userAgent,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      language: getLocale(),
      errors: recentErrors(),
    });
  }, [pages, activePage, schematicName]);

  const subjectOk = subject.trim().length >= SUBJECT_MIN && subject.trim().length <= SUBJECT_MAX;
  const canSend = subjectOk && description.trim().length > 0 && !busy;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setBusy(true);
    setError("");
    try {
      const ticket = await sendFeedback({
        kind,
        subject: subject.trim(),
        description: description.trim(),
        context,
        screenshot: attach && screenshot ? screenshot : undefined,
      });
      // Sent: the draft has done its job.
      set({ view: "sent", sent: ticket, subject: "", description: "", screenshot: null });
      addToast(t("Ticket {ref} created", { ref: ticket.ref }), "success", 3000);
    } catch (err) {
      if (err instanceof FaceApiError && err.status === 401) useFaceSession.setState({ user: null });
      setError(err instanceof Error ? err.message : t("Sending failed."));
    } finally {
      setBusy(false);
    }
  };

  const kindButton = (k: FeedbackKind, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={kind === k}
      onClick={() => set({ kind: k })}
      className={`px-3 py-1 text-xs border-r last:border-r-0 border-[var(--color-border)] ${kind === k ? "bg-emerald-500/15 text-emerald-800 font-medium" : "hover:bg-[var(--color-surface-hover)]"}`}
    >
      {label}
    </button>
  );

  return (
    <Frame
      titleId={titleId}
      title={kind === "bug" ? t("Report a bug") : t("Suggest a wish")}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className={`${secondary} mr-auto underline-offset-2 hover:underline`} style={{ color: "var(--color-text-muted)" }} onClick={() => openFeedback("list")}>
            {t("My reports")}
          </button>
          <button type="button" onClick={closeFeedback} disabled={busy} className={secondary} style={{ ...inputStyle, backgroundColor: "var(--color-surface)" }}>
            {t("Cancel")}
          </button>
          <button type="submit" disabled={!canSend} className="px-3 py-1.5 text-xs rounded bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50" data-testid="feedback-send">
            {busy ? t("Sending…") : t("Send")}
          </button>
        </>
      }
    >
      <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
        {t("Goes to the Odoo helpdesk, team “Intern”, under your name. You can follow it there.")}
      </p>
      <div role="radiogroup" aria-label={t("Kind")} className="inline-flex rounded border border-[var(--color-border)] overflow-hidden">
        {kindButton("bug", t("Bug"))}
        {kindButton("wish", t("Wish"))}
      </div>
      <div>
        <label htmlFor={subjectId} className="block text-xs font-medium mb-1">{t("Subject")}</label>
        <input
          id={subjectId}
          autoFocus
          value={subject}
          maxLength={SUBJECT_MAX}
          onChange={(e) => set({ subject: e.target.value })}
          placeholder={kind === "bug" ? t("e.g. The plan jumps when I turn it") : t("e.g. Layers for different exports")}
          className="w-full px-3 py-2 text-xs rounded"
          style={inputStyle}
        />
      </div>
      <div>
        <label htmlFor={descriptionId} className="block text-xs font-medium mb-1">{t("Description")}</label>
        <textarea
          id={descriptionId}
          rows={5}
          value={description}
          onChange={(e) => set({ description: e.target.value })}
          placeholder={kind === "bug" ? t("What did you do, what happened, what did you expect?") : t("What should it do, and what for?")}
          className="w-full px-3 py-2 text-xs rounded resize-y"
          style={inputStyle}
        />
      </div>
      <label className="flex items-start gap-2 text-xs cursor-pointer">
        <input type="checkbox" checked={attach} onChange={(e) => set({ attach: e.target.checked })} className="mt-0.5" data-testid="feedback-attach" />
        <span className="flex-1">
          {t("Attach a screenshot of the current view")}
          {attach && (
            <span className="block mt-1" style={{ color: "var(--color-text-muted)" }}>
              {screenshot ? (
                <img src={screenshot} alt={t("Screenshot")} className="max-h-24 rounded border border-[var(--color-border)]" data-testid="feedback-shot" />
              ) : shotFailed ? (
                t("The screenshot could not be taken — the report goes without it.")
              ) : (
                t("Taking the screenshot…")
              )}
            </span>
          )}
        </span>
      </label>
      <details className="text-xs">
        <summary className="cursor-pointer select-none" style={{ color: "var(--color-text-muted)" }}>{t("Technical details that are sent along")}</summary>
        <table className="mt-1 w-full">
          <tbody>
            {Object.entries(context).map(([k, v]) => (
              <tr key={k} className="align-top">
                <td className="pr-2 py-0.5 font-medium whitespace-nowrap">{k}</td>
                <td className="py-0.5 break-all whitespace-pre-wrap" style={{ color: "var(--color-text-muted)" }}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    </Frame>
  );
}

function Sent() {
  const t = useT();
  const titleId = useId();
  const sent = useFeedback((s) => s.sent);
  return (
    <Frame
      titleId={titleId}
      title={t("Thank you")}
      footer={
        <>
          <button type="button" className={`${secondary} mr-auto`} style={{ color: "var(--color-text-muted)" }} onClick={() => openFeedback("list")}>
            {t("My reports")}
          </button>
          <button type="button" onClick={closeFeedback} className="px-3 py-1.5 text-xs rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer" autoFocus>
            {t("Close")}
          </button>
        </>
      }
    >
      {sent && (
        <p className="text-xs" data-testid="feedback-sent">
          {t("Ticket {ref} is in the helpdesk.", { ref: sent.ref })}{" "}
          <a href={sent.url} target="_blank" rel="noopener noreferrer" className="text-emerald-700 underline">{t("Open in Odoo ↗")}</a>
        </p>
      )}
    </Frame>
  );
}

function MyReports() {
  const t = useT();
  const titleId = useId();
  const [rows, setRows] = useState<FeedbackTicket[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    listFeedback().then(
      (r) => { if (live) setRows(r); },
      (err) => {
        if (err instanceof FaceApiError && err.status === 401) useFaceSession.setState({ user: null });
        if (live) setError(err instanceof Error ? err.message : t("Loading failed."));
      },
    );
    return () => { live = false; };
  }, [t]);
  return (
    <Frame
      titleId={titleId}
      title={t("My reports")}
      footer={
        <>
          <span className="mr-auto flex gap-1">
            <button type="button" className={secondary} style={{ color: "var(--color-text-muted)" }} onClick={() => openFeedback("bug")}>
              {t("Report a bug")}
            </button>
            <button type="button" className={secondary} style={{ color: "var(--color-text-muted)" }} onClick={() => openFeedback("wish")}>
              {t("Suggest a wish")}
            </button>
          </span>
          <button type="button" onClick={closeFeedback} className={secondary} style={{ ...inputStyle, backgroundColor: "var(--color-surface)" }}>
            {t("Close")}
          </button>
        </>
      }
    >
      {error ? (
        <p role="alert" className="text-xs text-red-500">{error}</p>
      ) : rows === null ? (
        <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>{t("Loading…")}</p>
      ) : rows.length === 0 ? (
        <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>{t("Nothing reported yet.")}</p>
      ) : (
        <table className="w-full text-xs" data-testid="feedback-list">
          <thead>
            <tr className="text-left" style={{ color: "var(--color-text-muted)" }}>
              <th className="py-1 pr-2 font-medium">{t("No.")}</th>
              <th className="py-1 pr-2 font-medium">{t("Subject")}</th>
              <th className="py-1 pr-2 font-medium">{t("Stage")}</th>
              <th className="py-1 font-medium">{t("Date")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-[var(--color-border)] align-top">
                <td className="py-1 pr-2 whitespace-nowrap">
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-emerald-700 underline">{r.ref}</a>
                </td>
                <td className="py-1 pr-2">{r.subject}</td>
                <td className="py-1 pr-2 whitespace-nowrap">{r.stage ?? "—"}</td>
                <td className="py-1 whitespace-nowrap">{r.createDate ? formatOdooDate(r.createDate) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Frame>
  );
}
