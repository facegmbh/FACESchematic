/**
 * Versions of a drawing in Odoo (SPEC-zeichnung-versionen.md).
 *
 * A version is an attachment on the drawing's attachment, "<name>.faceschematic-version.json":
 * the drawing as JSON with every data URL from 64 KB up replaced by `face-blob:<sha256>`
 * (src/mcp/drawingBlobs.ts). Its metadata sit in `description` as JSON. Who made it and when
 * are Odoo's own create_uid and create_date.
 *
 * A stored content is an attachment on the drawing too, "<sha256>.faceschematic-blob", once per
 * hash. It holds the data URL's bytes with the URL's head ("data:image/png;base64,") in its
 * description, so loading gives back the very string the hash was taken of. A data URL whose
 * base64 does not survive decoding and encoding unchanged is kept whole, as text.
 *
 * Writing goes through drawingFiles.ts, so a project reader can make versions too.
 */
import { createHash } from "node:crypto";
import type { OdooClient } from "./odoo.js";
import { createFile, unlinkFiles, writeFile } from "./drawingFiles.js";
import { versionsToKeep } from "./versionsKeep.js";
import { blobRefsIn, extractBlobs, insertBlobs, MissingBlobsError } from "../drawingBlobs.generated.js";

export const VERSION_SUFFIX = ".faceschematic-version.json";
export const BLOB_SUFFIX = ".faceschematic-blob";
const DRAWING_SUFFIX = ".faceschematic.json";

export const VERSION_REASONS = ["save", "before-action", "claude", "restore", "manual"] as const;
export type VersionReason = (typeof VERSION_REASONS)[number];

/** What `description` holds on a version. */
export interface VersionMeta {
  v: 1;
  reason: VersionReason;
  action?: string;
  label?: string;
  named: boolean;
  /** The stored contents this version refers to. */
  blobs: string[];
  /** SHA-256 of the stored JSON — two points with the same fingerprint are the same state. */
  fp: string;
}

export interface VersionSummary {
  id: number;
  /** ms since the epoch. */
  createdAt: number;
  by: string | null;
  reason: VersionReason;
  action?: string;
  label?: string;
  named: boolean;
  sizeBytes: number;
}

type Many2one = [number, string] | false;

interface VersionRow {
  id: number;
  name: string;
  res_model: string | false;
  res_id: number;
  description: string | false;
  create_date: string;
  create_uid: Many2one;
  file_size: number;
  datas?: string | false;
}

const VERSION_FIELDS = ["name", "res_model", "res_id", "description", "create_date", "create_uid", "file_size"];

export class VersionNotFoundError extends Error {
  constructor() {
    super("Diese Version gibt es nicht (mehr).");
  }
}

export const sha256Hex = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
export const hashText = async (text: string) => sha256Hex(text);

/** Odoo's "YYYY-MM-DD HH:MM:SS" (UTC) as ms. */
export const odooDateMs = (value: string) => Date.parse(`${value.replace(" ", "T")}Z`);

export function parseVersionMeta(description: string | false): VersionMeta | null {
  try {
    const m = JSON.parse(String(description || "")) as Partial<VersionMeta>;
    if (!m || typeof m !== "object" || !VERSION_REASONS.includes(m.reason as VersionReason)) return null;
    return {
      v: 1,
      reason: m.reason as VersionReason,
      ...(typeof m.action === "string" ? { action: m.action } : {}),
      ...(typeof m.label === "string" && m.label ? { label: m.label } : {}),
      named: m.named === true,
      blobs: Array.isArray(m.blobs) ? m.blobs.filter((h): h is string => typeof h === "string") : [],
      fp: typeof m.fp === "string" ? m.fp : "",
    };
  } catch {
    return null;
  }
}

function toSummary(row: VersionRow, meta: VersionMeta): VersionSummary {
  return {
    id: row.id,
    createdAt: odooDateMs(row.create_date),
    by: row.create_uid ? row.create_uid[1] : null,
    reason: meta.reason,
    ...(meta.action ? { action: meta.action } : {}),
    ...(meta.label ? { label: meta.label } : {}),
    named: meta.named,
    sizeBytes: row.file_size,
  };
}

const versionName = (drawingName: string) =>
  (drawingName.endsWith(DRAWING_SUFFIX) ? drawingName.slice(0, -DRAWING_SUFFIX.length) : drawingName) + VERSION_SUFFIX;

/** Every version of a drawing, newest first, with its metadata. Rows with broken metadata are skipped. */
async function versionRows(odoo: OdooClient, drawingId: number): Promise<{ row: VersionRow; meta: VersionMeta }[]> {
  const rows = await odoo.call<VersionRow[]>(
    "ir.attachment",
    "search_read",
    [[["res_model", "=", "ir.attachment"], ["res_id", "=", drawingId], ["name", "=like", `%${VERSION_SUFFIX}`]]],
    { fields: VERSION_FIELDS, order: "create_date desc, id desc" },
  );
  return rows
    .map((row) => ({ row, meta: parseVersionMeta(row.description) }))
    .filter((x): x is { row: VersionRow; meta: VersionMeta } => x.meta !== null)
    .sort((a, b) => b.row.create_date.localeCompare(a.row.create_date) || b.row.id - a.row.id);
}

export async function listVersions(odoo: OdooClient, drawingId: number): Promise<VersionSummary[]> {
  return (await versionRows(odoo, drawingId)).map(({ row, meta }) => toSummary(row, meta));
}

/** Which of `hashes` are stored on the drawing, by attachment id. */
async function storedBlobs(odoo: OdooClient, drawingId: number, hashes: string[], withData: boolean) {
  if (hashes.length === 0) return new Map<string, { id: number; description: string | false; datas?: string | false }>();
  const rows = await odoo.call<{ id: number; name: string; description: string | false; datas?: string | false }[]>(
    "ir.attachment",
    "search_read",
    [[["res_model", "=", "ir.attachment"], ["res_id", "=", drawingId], ["name", "in", hashes.map((h) => h + BLOB_SUFFIX)]]],
    { fields: withData ? ["name", "description", "datas"] : ["name", "description"] },
  );
  return new Map(rows.map((r) => [r.name.slice(0, -BLOB_SUFFIX.length), r]));
}

// --- stored contents -------------------------------------------------------------------

export interface BlobRecord {
  /** base64 for Odoo's `datas`. */
  datas: string;
  mimetype: string;
  /** The head that goes back in front of the base64 to give the data URL ("" = datas is the whole URL as text). */
  head: string;
}

/** How a data URL is kept in Odoo: its bytes plus the head, or — if that would not give back
 *  the same string — the whole URL as text. */
export function blobRecordFor(dataUrl: string): BlobRecord {
  const comma = dataUrl.indexOf(",");
  const head = comma >= 0 ? dataUrl.slice(0, comma + 1) : "";
  const mimetype = /^data:([^;,]+)/.exec(head)?.[1] || "text/plain";
  if (head.endsWith(";base64,")) {
    const payload = dataUrl.slice(comma + 1);
    const bytes = Buffer.from(payload, "base64");
    if (bytes.toString("base64") === payload) return { datas: payload, mimetype, head };
  }
  return { datas: Buffer.from(dataUrl, "utf8").toString("base64"), mimetype: "text/plain", head: "" };
}

export function dataUrlFromBlob(datas: string, head: string): string {
  return head ? head + datas : Buffer.from(datas, "base64").toString("utf8");
}

const blobHead = (description: string | false): string => {
  try {
    const d = JSON.parse(String(description || "{}")) as { head?: unknown };
    return typeof d.head === "string" ? d.head : "";
  } catch {
    return "";
  }
};

export class BlobHashMismatchError extends Error {
  constructor() {
    super("Der Inhalt passt nicht zu seiner Kennung.");
  }
}

/** Store one content on the drawing, unless it is there already. The hash is checked here,
 *  so a version can never point at the wrong underlay. */
export async function putBlob(odoo: OdooClient, drawingId: number, hash: string, dataUrl: string): Promise<{ stored: boolean }> {
  if (sha256Hex(dataUrl) !== hash) throw new BlobHashMismatchError();
  if ((await storedBlobs(odoo, drawingId, [hash], false)).has(hash)) return { stored: false };
  const rec = blobRecordFor(dataUrl);
  await createFile(odoo, {
    name: hash + BLOB_SUFFIX,
    res_model: "ir.attachment",
    res_id: drawingId,
    datas: rec.datas,
    mimetype: rec.mimetype,
    description: JSON.stringify({ v: 1, head: rec.head }),
  });
  return { stored: true };
}

// --- making and loading versions ---------------------------------------------------------

export interface NewVersion {
  /** The drawing with large data URLs already taken out. */
  data: unknown;
  reason: VersionReason;
  action?: string;
  label?: string;
}

export type CreateVersionResult =
  | { created: true; version: VersionSummary }
  | { unchanged: true; version: VersionSummary }
  | { missing: string[] };

/**
 * Make a point. Answers `missing` when stored contents are not there yet (the client uploads
 * them and asks again), `unchanged` when the newest point already holds this state — a label
 * given then names that point instead of making a copy of it.
 */
export async function createVersion(
  odoo: OdooClient,
  drawing: { id: number; name: string },
  v: NewVersion,
): Promise<CreateVersionResult> {
  const json = JSON.stringify(v.data);
  const fp = sha256Hex(json);
  const blobs = blobRefsIn(v.data);
  const have = await storedBlobs(odoo, drawing.id, blobs, false);
  const missing = blobs.filter((h) => !have.has(h));
  if (missing.length) return { missing };

  const label = v.label?.trim().slice(0, 120) || undefined;
  const [newest] = await versionRows(odoo, drawing.id);
  if (newest && newest.meta.fp === fp) {
    if (label && newest.meta.label !== label) {
      const meta: VersionMeta = { ...newest.meta, label, named: true };
      await writeFile(odoo, [newest.row.id], { description: JSON.stringify(meta) });
      return { unchanged: true, version: toSummary(newest.row, meta) };
    }
    return { unchanged: true, version: toSummary(newest.row, newest.meta) };
  }

  const meta: VersionMeta = {
    v: 1,
    reason: v.reason,
    ...(v.action ? { action: v.action.slice(0, 80) } : {}),
    ...(label ? { label } : {}),
    named: Boolean(label),
    blobs,
    fp,
  };
  const id = await createFile(odoo, {
    name: versionName(drawing.name),
    res_model: "ir.attachment",
    res_id: drawing.id,
    datas: Buffer.from(json, "utf8").toString("base64"),
    mimetype: "application/json",
    description: JSON.stringify(meta),
  });
  const [row] = await odoo.call<VersionRow[]>("ir.attachment", "read", [[id]], { fields: VERSION_FIELDS });
  return { created: true, version: toSummary(row, meta) };
}

/** A version with its stored contents put back — the full drawing as it was. */
export async function loadVersion(odoo: OdooClient, drawingId: number, versionId: number) {
  const rows = await odoo.call<VersionRow[]>("ir.attachment", "read", [[versionId]], { fields: [...VERSION_FIELDS, "datas"] });
  const row = rows[0];
  const meta = row && parseVersionMeta(row.description);
  if (!row || !meta || row.res_model !== "ir.attachment" || row.res_id !== drawingId || !row.name.endsWith(VERSION_SUFFIX)) {
    throw new VersionNotFoundError();
  }
  const stored = JSON.parse(Buffer.from(String(row.datas || ""), "base64").toString("utf8")) as unknown;
  const blobs = await storedBlobs(odoo, drawingId, blobRefsIn(stored), true);
  let data: unknown;
  try {
    data = insertBlobs(stored, (h) => {
      const b = blobs.get(h);
      return b && b.datas ? dataUrlFromBlob(b.datas, blobHead(b.description)) : undefined;
    });
  } catch (e) {
    if (e instanceof MissingBlobsError) {
      throw new Error(`Version ${versionId}: ${e.missing.length} abgelegte Inhalte fehlen in Odoo.`);
    }
    throw e;
  }
  return { ...toSummary(row, meta), data };
}

// --- after a new point: thinning and clearing out contents -----------------------------------

/** Contents younger than this are never cleared: a tab may have uploaded them for a point it
 *  is about to make. */
export const BLOB_GRACE_MS = 10 * 60 * 1000;

/**
 * Thin out a drawing's versions (versionsKeep.ts) and delete stored contents no remaining
 * version refers to. Ages count from the newest point's create_date unless `at` is given. Called after every new point; a failure here is logged, never reported —
 * the point itself is made.
 */
export async function thinVersions(odoo: OdooClient, drawingId: number, at?: number): Promise<{ versions: number; blobs: number }> {
  const all = await versionRows(odoo, drawingId);
  // Odoo's clock, not ours: the newest point was just made, its create_date is Odoo's "now".
  const now = at ?? (all.length ? odooDateMs(all[0].row.create_date) : Date.now());
  const keep = versionsToKeep(
    all.map(({ row, meta }) => ({ id: row.id, createdAt: odooDateMs(row.create_date), named: meta.named })),
    now,
  );
  const dropVersions = all.filter(({ row }) => !keep.has(row.id)).map(({ row }) => row.id);
  const used = new Set(all.filter(({ row }) => keep.has(row.id)).flatMap(({ meta }) => meta.blobs));
  const blobRows = await odoo.call<{ id: number; name: string; create_date: string }[]>(
    "ir.attachment",
    "search_read",
    [[["res_model", "=", "ir.attachment"], ["res_id", "=", drawingId], ["name", "=like", `%${BLOB_SUFFIX}`]]],
    { fields: ["name", "create_date"] },
  );
  const dropBlobs = blobRows
    .filter((b) => !used.has(b.name.slice(0, -BLOB_SUFFIX.length)) && now - odooDateMs(b.create_date) > BLOB_GRACE_MS)
    .map((b) => b.id);
  await unlinkFiles(odoo, [...dropVersions, ...dropBlobs]);
  return { versions: dropVersions.length, blobs: dropBlobs.length };
}

/** Name a version (`named: true`), or with an empty label make it an automatic point again. */
export async function renameVersion(odoo: OdooClient, drawingId: number, versionId: number, label: string): Promise<VersionSummary> {
  const rows = await odoo.call<VersionRow[]>("ir.attachment", "read", [[versionId]], { fields: VERSION_FIELDS });
  const row = rows[0];
  const meta = row && parseVersionMeta(row.description);
  if (!row || !meta || row.res_model !== "ir.attachment" || row.res_id !== drawingId || !row.name.endsWith(VERSION_SUFFIX)) {
    throw new VersionNotFoundError();
  }
  const clean = label.trim().slice(0, 120);
  const { label: _old, ...rest } = meta;
  const next: VersionMeta = clean ? { ...rest, label: clean, named: true } : { ...rest, named: false };
  await writeFile(odoo, [versionId], { description: JSON.stringify(next) });
  return toSummary(row, next);
}

/**
 * The point made when a drawing is saved: from the full data just written, contents stored
 * straight away (the backend has them already), then thinned. Never throws — the save has
 * happened; a failure comes back as a message for the client's notice.
 */
export async function versionOnSave(odoo: OdooClient, drawing: { id: number; name: string }, data: unknown): Promise<{ versionError?: string }> {
  try {
    const { data: stored, blobs } = await extractBlobs(data, hashText);
    for (const [hash, url] of blobs) await putBlob(odoo, drawing.id, hash, url);
    const result = await createVersion(odoo, drawing, { data: stored, reason: "save" });
    if ("missing" in result) return { versionError: "Abgelegte Inhalte fehlen." };
    if ("created" in result) {
      await thinVersions(odoo, drawing.id).catch((e) => console.error("[versions] thinning", drawing.id, e));
    }
    return {};
  } catch (e) {
    console.error("[versions] point on save", drawing.id, e);
    return { versionError: "Die Version zu diesem Speichern ließ sich nicht anlegen." };
  }
}
