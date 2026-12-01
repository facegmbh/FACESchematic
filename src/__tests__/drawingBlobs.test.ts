/**
 * Large contents stored once (SPEC-zeichnung-versionen.md, Task 74): data URLs from 64 KB
 * up come out as `face-blob:<sha256>` and go back in byte-equal.
 */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import {
  BLOB_MIN_CHARS,
  blobRefsIn,
  extractBlobs,
  insertBlobs,
  MissingBlobsError,
  type HashText,
} from "../mcp/drawingBlobs";

const sha256: HashText = async (s) => createHash("sha256").update(s, "utf8").digest("hex");

/** A data URL of exactly `chars` characters. */
const dataUrl = (chars: number, fill = "A", head = "data:application/pdf;base64,") =>
  head + fill.repeat(chars - head.length);

describe("extractBlobs", () => {
  it("takes out large data URLs and leaves small ones in", async () => {
    const big = dataUrl(BLOB_MIN_CHARS);
    const small = dataUrl(BLOB_MIN_CHARS - 1, "B");
    const drawing = { pages: [{ underlay: { src: big } }], logo: small };
    const { data, blobs } = await extractBlobs(drawing, sha256);
    const hash = await sha256(big);
    expect(data).toEqual({ pages: [{ underlay: { src: `face-blob:${hash}` } }], logo: small });
    expect([...blobs]).toEqual([[hash, big]]);
  });

  it("does not change the input", async () => {
    const big = dataUrl(BLOB_MIN_CHARS);
    const drawing = { a: [big] };
    await extractBlobs(drawing, sha256);
    expect(drawing.a[0]).toBe(big);
  });

  it("stores the same content once, wherever it appears", async () => {
    const big = dataUrl(BLOB_MIN_CHARS + 10, "C");
    const other = dataUrl(BLOB_MIN_CHARS + 10, "D", "data:image/png;base64,");
    const { data, blobs } = await extractBlobs({ a: big, b: [big, { c: other }] }, sha256);
    expect(blobs.size).toBe(2);
    expect(blobRefsIn(data)).toEqual([await sha256(big), await sha256(other)].sort());
  });

  it("leaves long strings that are not data URLs alone", async () => {
    const text = "x".repeat(BLOB_MIN_CHARS * 2);
    const { data, blobs } = await extractBlobs({ note: text }, sha256);
    expect(data).toEqual({ note: text });
    expect(blobs.size).toBe(0);
  });

  it("refuses a hash function that does not give 64 hex characters", async () => {
    await expect(extractBlobs({ a: dataUrl(BLOB_MIN_CHARS) }, async () => "nope")).rejects.toThrow(/64 hex/);
  });
});

describe("insertBlobs", () => {
  it("gives back the very same drawing, byte for byte", async () => {
    const drawing = {
      schemaVersion: 52,
      pages: [
        { id: "p1", underlay: { src: dataUrl(BLOB_MIN_CHARS * 3, "Q") }, symbols: [{ id: "s", x: 1.5 }] },
        { id: "p2", photo: dataUrl(BLOB_MIN_CHARS + 1, "Z", "data:image/jpeg;name=foto.jpg;base64,"), empty: null, flag: false },
      ],
      small: dataUrl(100),
    };
    const { data, blobs } = await extractBlobs(drawing, sha256);
    expect(JSON.stringify(data).length).toBeLessThan(1000);
    const back = insertBlobs(data, (h) => blobs.get(h));
    expect(JSON.stringify(back)).toBe(JSON.stringify(drawing));
  });

  it("names every missing content instead of opening a drawing with holes", async () => {
    const a = dataUrl(BLOB_MIN_CHARS, "A");
    const b = dataUrl(BLOB_MIN_CHARS, "B");
    const { data } = await extractBlobs({ a, b }, sha256);
    try {
      insertBlobs(data, () => undefined);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(MissingBlobsError);
      expect((e as MissingBlobsError).missing).toEqual([await sha256(a), await sha256(b)].sort());
    }
  });

  it("only treats exact references as references", () => {
    const drawing = { a: "face-blob:abc", b: `see face-blob:${"0".repeat(64)}` };
    expect(insertBlobs(drawing, () => "X")).toEqual(drawing);
    expect(blobRefsIn(drawing)).toEqual([]);
  });
});
