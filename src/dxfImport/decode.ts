/**
 * A DXF file as text. Since AutoCAD 2007 a DXF is UTF-8; older ones are in the drawing's
 * code page, on German plans Windows-1252 — read as UTF-8 their "m²" and umlauts break.
 */
export async function dxfText(file: Blob): Promise<string> {
  const bytes = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return utf8.includes("�") ? new TextDecoder("windows-1252").decode(bytes) : utf8;
}
