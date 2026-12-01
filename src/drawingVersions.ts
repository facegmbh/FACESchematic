/**
 * Versions of an Odoo drawing, from the editor's side (SPEC-zeichnung-versionen.md).
 *
 * Points are made by the backend on every save; this module adds the others:
 * - before big actions (`beforeBigAction`, hooked into the store) — at most one every 2 minutes;
 * - before Claude's first change (`beforeClaudeChange`) — again only after 10 quiet minutes;
 * - by hand, with a name (`makeVersionNow`);
 * - before restoring an older version (`restoreVersion`).
 *
 * Only the tab holding the lock makes points; without an Odoo drawing or without the lock
 * nothing happens. The state is taken synchronously, the upload runs in the background — a big
 * action never waits for the network. Large data URLs (the plan underlay) go up once per content:
 * the backend names what it is missing, this module sends exactly that.
 */
import { faceApi, FaceApiError } from "./faceBackend";
import { getTabId, useOdooPresence } from "./faceDrawings";
import { extractBlobs, type HashText } from "./mcp/drawingBlobs";
import { setBigActionHook, useSchematicStore } from "./store";
import { t } from "./i18n";
import type { SchematicFile } from "./types";

export const BIG_ACTION_GAP_MS = 2 * 60 * 1000;
export const CLAUDE_QUIET_MS = 10 * 60 * 1000;

export type VersionReason = "save" | "before-action" | "claude" | "restore" | "manual";

export interface VersionSummary {
  id: number;
  createdAt: number;
  by: string | null;
  reason: VersionReason;
  action?: string;
  label?: string;
  named: boolean;
  sizeBytes: number;
}

export type PointResult = { created: true; version: VersionSummary } | { unchanged: true; version: VersionSummary };

/** Test seam for the throttles. */
export const versionClock = { now: () => Date.now() };

const store = () => useSchematicStore.getState();

// --- hashing, with the underlay's hash kept between points ----------------------------------

let hashCache = new Map<string, string>();

const sha256Hex: HashText = async (text) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
};

/** Hash each data URL once while it stays in the drawing: a 20 MB underlay is not re-hashed
 *  before every big action. Only the URLs of the latest point are remembered. */
async function extract(file: SchematicFile) {
  const used = new Map<string, string>();
  const cached: HashText = async (text) => {
    const h = hashCache.get(text) ?? (await sha256Hex(text));
    used.set(text, h);
    return h;
  };
  const out = await extractBlobs(file, cached);
  hashCache = used;
  return out;
}

// --- sending a point -------------------------------------------------------------------------

interface PointOpts {
  reason: VersionReason;
  action?: string;
  label?: string;
}

/** Make a point of `file` on the drawing; uploads the contents the backend does not have yet. */
export async function sendPoint(drawingId: number, file: SchematicFile, opts: PointOpts): Promise<PointResult> {
  const { data, blobs } = await extract(file);
  const body = { tabId: getTabId(), data, ...opts };
  const post = () => faceApi<PointResult>(`/face/api/drawings/${drawingId}/versions`, { method: "POST", body });
  try {
    return await post();
  } catch (err) {
    if (!(err instanceof FaceApiError && err.status === 409 && err.body.reason === "missing")) throw err;
    for (const hash of (err.body.missing as string[]) ?? []) {
      const dataUrl = blobs.get(hash);
      if (dataUrl === undefined) throw new Error(`Inhalt ${hash.slice(0, 12)} ist nicht in dieser Zeichnung.`);
      await faceApi(`/face/api/drawings/${drawingId}/blobs/${hash}`, { method: "PUT", body: { tabId: getTabId(), dataUrl } });
    }
    return post();
  }
}

/** The drawing this tab may make points for: linked to Odoo, and this tab holds the lock. */
function editableDrawing(): number | null {
  const ref = store().odooDrawing;
  if (!ref || useOdooPresence.getState().role !== "editor") return null;
  return ref.drawingId;
}

function reportFailure(err: unknown): void {
  // A lost lock is not worth a toast — the lock banner says so already.
  if (err instanceof FaceApiError && err.status === 409) return;
  console.error("version point:", err);
  store().addToast(t("Could not create a version point — saving still works."), "error");
}

let lastBigAction: { drawingId: number; at: number } | null = null;
let lastClaudeChange: { drawingId: number; at: number } | null = null;

/** Forget the throttles (tests; a newly opened drawing starts fresh anyway). */
export function resetVersionThrottles(): void {
  lastBigAction = null;
  lastClaudeChange = null;
}

/**
 * A point before a big action — the state right now, before the action changes it.
 * At most one every 2 minutes per drawing; returns the upload (tests wait for it), or null
 * when no point was made.
 */
export function beforeBigAction(action: string): Promise<void> | null {
  const drawingId = editableDrawing();
  if (drawingId === null) return null;
  const now = versionClock.now();
  if (lastBigAction?.drawingId === drawingId && now - lastBigAction.at < BIG_ACTION_GAP_MS) return null;
  lastBigAction = { drawingId, at: now };
  const file = store().exportToJSON();
  return sendPoint(drawingId, file, { reason: "before-action", action }).then(() => undefined, reportFailure);
}

/**
 * A point before Claude changes the drawing: before the first change, and again only once
 * Claude has changed nothing for 10 minutes. Every change counts as activity.
 */
export function beforeClaudeChange(): Promise<void> | null {
  const drawingId = editableDrawing();
  if (drawingId === null) return null;
  const now = versionClock.now();
  const quiet = lastClaudeChange?.drawingId !== drawingId || now - lastClaudeChange.at >= CLAUDE_QUIET_MS;
  lastClaudeChange = { drawingId, at: now };
  if (!quiet) return null;
  const file = store().exportToJSON();
  return sendPoint(drawingId, file, { reason: "claude" }).then(() => undefined, reportFailure);
}

/** „Version jetzt anlegen…“: always, with a name. Throws, so the dialog can say why. */
export async function makeVersionNow(label: string): Promise<PointResult> {
  const drawingId = editableDrawing();
  if (drawingId === null) throw new Error(t("Only the tab editing this drawing can create versions."));
  return sendPoint(drawingId, store().exportToJSON(), { reason: "manual", label });
}

/** Hook the store's beforeBigAction up to version points (FACE build only). */
export function startDrawingVersions(): void {
  setBigActionHook((action) => void beforeBigAction(action));
}

// --- list, load, name, copy, restore -----------------------------------------------------

export const listVersions = (drawingId: number) => faceApi<VersionSummary[]>(`/face/api/drawings/${drawingId}/versions`);

export const loadVersion = (drawingId: number, versionId: number) =>
  faceApi<VersionSummary & { data: SchematicFile }>(`/face/api/drawings/${drawingId}/versions/${versionId}`);

export const renameVersion = (drawingId: number, versionId: number, label: string) =>
  faceApi<VersionSummary>(`/face/api/drawings/${drawingId}/versions/${versionId}`, {
    method: "PATCH",
    body: { tabId: getTabId(), label },
  });

/** „Als neue Zeichnung speichern…“ — for readers too. Answers the new drawing. */
export const copyVersion = (drawingId: number, versionId: number, name: string) =>
  faceApi<{ id: number; name: string; projectId: number }>(`/face/api/drawings/${drawingId}/versions/${versionId}/copy`, {
    method: "POST",
    body: { name },
  });

/**
 * Put an older version in the editor. The state before is kept as a point „Vor
 * Wiederherstellen“ first — if that fails, nothing is restored. Odoo itself changes only with
 * the next save; ⌘Z takes the restore back.
 */
export async function restoreVersion(versionId: number): Promise<void> {
  const drawingId = editableDrawing();
  if (drawingId === null) throw new Error(t("Only the tab editing this drawing can restore versions."));
  const seq = store().loadSeq;
  await sendPoint(drawingId, store().exportToJSON(), { reason: "restore" });
  const v = await loadVersion(drawingId, versionId);
  // The user opened something else meanwhile: don't pour this version into it.
  if (store().loadSeq !== seq || store().odooDrawing?.drawingId !== drawingId) return;
  store().replaceContent(v.data);
}
