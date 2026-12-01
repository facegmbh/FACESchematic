/**
 * Large contents of a drawing, stored once (SPEC-zeichnung-versionen.md).
 *
 * A PDF underlay or a product photo sits in the drawing as a data URL of up to tens of
 * megabytes, and it rarely changes between two versions. So before a version is stored,
 * every data URL from 64 KB up is taken out and replaced by `face-blob:<sha256>`; the
 * content goes to Odoo once per hash and drawing, and loading a version puts it back.
 *
 * The hash is SHA-256 over the data URL exactly as it stands (header included), as
 * lowercase hex. That keeps the round trip byte-equal: what is put back is the very string
 * that was taken out.
 *
 * Pure and free of app imports: it runs in the editor and, copied by
 * mcp-server/scripts/sync-protocol.mjs, in the backend. The hash function comes from the
 * caller — `crypto.subtle` in the browser (with a cache for the underlay), `node:crypto`
 * in the backend.
 */

/** Data URLs from this length on are stored apart from the version. */
export const BLOB_MIN_CHARS = 64 * 1024;
export const BLOB_REF_PREFIX = "face-blob:";

const REF_PATTERN = /^face-blob:([0-9a-f]{64})$/;

/** SHA-256 of a string as 64 lowercase hex characters. */
export type HashText = (text: string) => Promise<string>;

/** Is this a data URL big enough to be stored apart? */
export function isBlobCandidate(value: string, minChars = BLOB_MIN_CHARS): boolean {
  return value.length >= minChars && value.startsWith("data:");
}

/** The hash a string refers to, if it is a blob reference. */
export function blobRefHash(value: string): string | null {
  const m = REF_PATTERN.exec(value);
  return m ? m[1] : null;
}

export const blobRef = (hash: string) => `${BLOB_REF_PREFIX}${hash}`;

export interface ExtractedDrawing<T> {
  /** The drawing with every large data URL replaced by its reference. */
  data: T;
  /** Hash → data URL, each content once. */
  blobs: Map<string, string>;
}

/** Collect every large data URL in `value`, in order of first appearance. */
function collect(value: unknown, minChars: number, out: Set<string>): void {
  if (typeof value === "string") {
    if (isBlobCandidate(value, minChars)) out.add(value);
  } else if (Array.isArray(value)) {
    for (const v of value) collect(v, minChars, out);
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value)) collect(v, minChars, out);
  }
}

/** Copy `value`, replacing strings through `swap` (which returns undefined to keep one). */
function mapStrings(value: unknown, swap: (s: string) => string | undefined): unknown {
  if (typeof value === "string") return swap(value) ?? value;
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, swap));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = mapStrings(v, swap);
    return out;
  }
  return value;
}

/**
 * Take the large data URLs out of a drawing. The input is not changed; the same content
 * appearing twice becomes one blob.
 */
export async function extractBlobs<T>(drawing: T, hash: HashText, minChars = BLOB_MIN_CHARS): Promise<ExtractedDrawing<T>> {
  const found = new Set<string>();
  collect(drawing, minChars, found);
  if (found.size === 0) return { data: drawing, blobs: new Map() };
  const hashOf = new Map<string, string>();
  const blobs = new Map<string, string>();
  for (const url of found) {
    const h = await hash(url);
    if (!/^[0-9a-f]{64}$/.test(h)) throw new Error(`hash function returned "${h.slice(0, 20)}…", not 64 hex characters`);
    hashOf.set(url, h);
    blobs.set(h, url);
  }
  const data = mapStrings(drawing, (s) => {
    const h = hashOf.get(s);
    return h ? blobRef(h) : undefined;
  }) as T;
  return { data, blobs };
}

/** Every hash `value` refers to, sorted, each once. */
export function blobRefsIn(value: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === "string") {
      const h = blobRefHash(v);
      if (h) out.add(h);
    } else if (Array.isArray(v)) {
      for (const x of v) walk(x);
    } else if (v && typeof v === "object") {
      for (const x of Object.values(v)) walk(x);
    }
  };
  walk(value);
  return [...out].sort();
}

export class MissingBlobsError extends Error {
  readonly missing: string[];
  constructor(missing: string[]) {
    super(`${missing.length} stored content(s) missing: ${missing.map((h) => h.slice(0, 12)).join(", ")}`);
    this.missing = missing;
  }
}

/**
 * Put the contents back. `lookup` gives the data URL for a hash; a hash it does not know
 * throws `MissingBlobsError` listing all of them — a version with a hole would open as a
 * drawing without its underlay, and nobody would notice until it was saved over.
 */
export function insertBlobs<T>(drawing: T, lookup: (hash: string) => string | undefined): T {
  const missing = new Set<string>();
  const data = mapStrings(drawing, (s) => {
    const h = blobRefHash(s);
    if (!h) return undefined;
    const url = lookup(h);
    if (url === undefined) missing.add(h);
    return url;
  }) as T;
  if (missing.size) throw new MissingBlobsError([...missing].sort());
  return data;
}
