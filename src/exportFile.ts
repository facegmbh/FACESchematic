/**
 * One place for what every export shares: the file's name, the download itself and the
 * word to the user that it happened. A browser download is easy to miss — the file lands
 * in a folder without the page changing — so each export says which file it wrote.
 */
import { useSchematicStore } from "./store";
import { describeExportError } from "./exportCapturePrep";
import { t } from "./i18n";

/** A name part with everything a file system refuses taken out — umlauts and the like stay. */
export function safeFilePart(raw: string): string {
  return raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");
}

function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * "Projekt - Dokument - 2026-12-10.pdf": what it belongs to, what it is, and when it was
 * drawn — enough to tell two exports apart in a downloads folder or a mail attachment.
 */
export function exportFileName(
  document: string,
  ext: string,
  project: string = useSchematicStore.getState().schematicName,
  date: Date = new Date(),
): string {
  const parts: string[] = [];
  for (const raw of [project, document]) {
    const part = safeFilePart(raw ?? "");
    if (part && !parts.some((p) => p.toLowerCase() === part.toLowerCase())) parts.push(part);
  }
  if (parts.length === 0) parts.push(t("Untitled"));
  parts.push(isoDate(date));
  return `${parts.join(" - ")}.${ext}`;
}

/** Tell the user the file is on its way, by name. */
export function notifyExported(fileName: string): void {
  useSchematicStore.getState().addToast(t("Exported: {name}", { name: fileName }), "success");
}

/** Hand a finished file to the browser and say so. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = fileName;
  link.href = url;
  link.click();
  // The click only queues the download; revoke after it has been picked up.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  notifyExported(fileName);
}

/** Save a jsPDF document and say so. */
export function savePdf(doc: { save: (fileName: string) => unknown }, fileName: string): void {
  doc.save(fileName);
  notifyExported(fileName);
}

/**
 * Run an export that takes a moment: a notice while it works, and a reason when it fails.
 * The buttons fire and forget, so without this a slow export looks like a dead button and
 * a failed one like nothing at all.
 */
export async function withExportFeedback(run: () => Promise<void>): Promise<void> {
  const id = crypto.randomUUID();
  const store = useSchematicStore;
  store.setState((s) => ({ toasts: [...s.toasts, { id, message: t("Creating export…"), type: "info" }] }));
  // Let the notice paint before the export starts to occupy the main thread.
  await new Promise((resolve) => setTimeout(resolve, 30));
  try {
    await run();
  } catch (err) {
    console.error("Export failed:", err);
    store.getState().addToast(t("Export failed — {reason}", { reason: describeExportError(err) }), "error");
  } finally {
    store.getState().removeToast(id);
  }
}
