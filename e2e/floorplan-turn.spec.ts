import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

/**
 * Turning the plan underlay. Asked for 30.11.2026 after a field test: "Planunterlage muss
 * man drehen können" — free angles, because scans come in crooked. A quarter turn for a
 * plan on its side, any angle typed in, and two clicks along a wall to straighten it.
 */
/** A small floor plan as PNG: an outer wall, two partitions, a door gap — something to see
 *  turn. Written by hand so the spec needs neither pdf.js nor an image library. */
function planPng(w = 600, h = 400): Buffer {
  const px = new Uint8Array(w * h).fill(255);
  const rect = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px[y * w + x] = 40;
  };
  rect(20, 20, 580, 30); rect(20, 370, 580, 380); rect(20, 20, 30, 380); rect(570, 20, 580, 380);
  rect(250, 30, 256, 160); rect(250, 220, 256, 370); rect(256, 200, 570, 206);
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; Buffer.from(px.subarray(y * w, (y + 1) * w)).copy(raw, y * (w + 1) + 1); }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const SHOTS = process.env.FLOORPLAN_TURN_SHOTS;

test.slow();

test("floorplan: the underlay turns by quarter turns, by a typed angle and by straightening", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add floorplan page — an architect's drawing with device symbols").click();
  const planPath = join(mkdtempSync(join(tmpdir(), "turn-")), "plan.png");
  writeFileSync(planPath, planPng());
  await page.setInputFiles('input[type="file"][accept*="application/pdf"]', planPath);
  const img = page.locator('img[alt="plan.png"]');
  await expect(img).toBeVisible({ timeout: 30_000 });

  const turn = () => page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = useSchematicStore.getState();
    const p = st.pages.find((pp) => pp.id === st.activePage) as unknown as { underlay: { rotationDeg?: number } };
    return p.underlay.rotationDeg ?? 0;
  });
  const input = page.getByTestId("floorplan-underlay-turn-input");

  // ── A quarter turn to the right, and back ──
  await page.getByRole("button", { name: "Turn the plan a quarter turn to the right" }).click();
  expect(await turn()).toBe(90);
  await expect(input).toHaveValue("90");
  await expect(img.locator("..")).toHaveCSS("transform", /matrix\(/);
  await page.getByRole("button", { name: "Turn the plan a quarter turn to the left" }).click();
  expect(await turn()).toBe(0);

  // ── Any angle typed in ──
  await input.fill("-3.5");
  await input.press("Enter");
  expect(await turn()).toBe(-3.5);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/turned.png` });

  // ── Straighten: two clicks along a line 2° off level ──
  await page.getByRole("button", { name: /Straighten/ }).click();
  await expect(page.getByText(/Click one end of a wall/)).toBeVisible();
  const paper = page.locator("div.bg-white.shadow-xl").first();
  const box = (await paper.boundingBox())!;
  const ax = box.x + box.width * 0.3, ay = box.y + box.height * 0.5;
  const len = box.width * 0.4;
  const slope = Math.tan((2 * Math.PI) / 180);
  await page.mouse.click(ax, ay);
  await page.mouse.move(ax + len, ay + len * slope, { steps: 4 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/straighten.png` });
  await page.mouse.click(ax + len, ay + len * slope);
  await expect(page.getByText(/Plan turned by/)).toBeVisible();
  // -3.5 and another -2 to level the clicked line.
  expect(await turn()).toBeCloseTo(-5.5, 0);
  // The tool hands back to Select once done.
  await expect(page.getByText(/Click one end of a wall/)).toHaveCount(0);

  // ── The turned plan goes into the PDF ──
  const download = page.waitForEvent("download", { timeout: 60_000 });
  await page.getByRole("button", { name: "Export PDF" }).click();
  const file = await download;
  const path = SHOTS ? `${SHOTS}/turned.pdf` : await file.path();
  if (SHOTS) await file.saveAs(path);
  const { readFileSync } = await import("node:fs");
  const bytes = readFileSync(path);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  // The turned raster goes in as JPEG; the flat one would have stayed PNG.
  expect(bytes.includes(Buffer.from("/DCTDecode"))).toBe(true);

  expect(errors).toEqual([]);
});
