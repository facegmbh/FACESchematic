import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Beams and trusses (asked for 01.12.2026: "Objekte wie Balken, Traversen … zeichnen").
 * Drawn like a wall run, at their real width, labelled, edited under Properties, in the PDF.
 */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEklEQVR4nGP8//8/AzJgYkAFRPEBW1YDzUZ2eiIAAAAASUVORK5CYII=";
const SHOTS = process.env.STRUCTURE_SHOTS;

test("floorplan: draw a truss and a beam, set them under Properties, export them", async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const planPath = join(mkdtempSync(join(tmpdir(), "floorplan-")), "plan.png");
  writeFileSync(planPath, Buffer.from(PNG_BASE64, "base64"));

  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add floorplan page — an architect's drawing with device symbols").click();
  await page.setInputFiles('input[type="file"][accept*="application/pdf"]', planPath);
  await expect(page.locator('img[alt="plan.png"]')).toBeVisible({ timeout: 30_000 });

  const paper = page.locator("div.bg-white.shadow-xl").first();
  const box = (await paper.boundingBox())!;
  const at = (fx: number, fy: number) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });

  // ── A truss: two clicks and Enter ──
  await page.getByTestId("floorplan-tool-structure").click();
  await expect(page.getByTestId("floorplan-structure-kind")).toBeVisible();
  let p = at(0.2, 0.3); await page.mouse.click(p.x, p.y);
  p = at(0.7, 0.3); await page.mouse.click(p.x, p.y);
  await page.keyboard.press("Enter");

  const truss = paper.locator('[data-structure-kind="truss"][data-structure-id]');
  await expect(truss).toHaveCount(1);
  await expect(page.getByTestId("panel-tab-properties")).toHaveAttribute("aria-selected", "true");
  const props = page.getByTestId("structure-properties");
  await expect(props).toBeVisible();
  await expect(props).toContainText(/Truss F34 · \d+,\d\d m/);
  // Drawn with its lacing: more lines than the two chords and two caps.
  expect(await truss.locator("line").count()).toBeGreaterThan(4);

  // Underside height and another system.
  await page.getByTestId("structure-height").fill("4.5");
  await page.getByTestId("structure-truss-type").selectOption("F44");
  await expect(page.getByTestId("structure-width")).toHaveValue("400");
  await expect(truss.locator("[data-structure-caption]")).toContainText(/Truss F44 · .* · UK 4,50 m/);

  // ── A beam: pick the kind next to the tool; it is one straight piece, done on the second click ──
  await page.getByTestId("floorplan-structure-kind").getByRole("button", { name: "Beam" }).click();
  p = at(0.2, 0.6); await page.mouse.click(p.x, p.y);
  p = at(0.5, 0.6); await page.mouse.click(p.x, p.y);
  const beam = paper.locator('[data-structure-kind="beam"][data-structure-id]');
  await expect(beam).toHaveCount(1);
  // Not running on like a line: moving on draws no rubber band from its end.
  p = at(0.5, 0.8); await page.mouse.move(p.x, p.y);
  await expect(paper.locator('[data-structure-kind="beam"]:not([data-structure-id])')).toHaveCount(0);
  // Overhead: its edges are dashed.
  await expect(beam.locator("polyline[stroke-dasharray]").first()).toBeAttached();

  // ── Appearance: solid, filled, caption off — and back on ──
  const caption = beam.locator("[data-structure-caption]");
  await expect(caption).toHaveCount(1);
  await page.getByTestId("structure-line-solid").click();
  await expect(beam.locator("polyline[stroke-dasharray]")).toHaveCount(0);
  await page.getByTestId("structure-fill").check();
  await expect(beam.locator("polygon")).toHaveCount(1);
  await page.getByTestId("structure-captionLength").uncheck();
  await expect(caption).toHaveText("Beam");
  await page.getByTestId("structure-caption").uncheck();
  await expect(caption).toHaveCount(0);
  await page.getByTestId("structure-caption").check();
  await expect(caption).toHaveCount(1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/appearance.png` });
  await page.getByTestId("structure-line-dashed").click();

  // ── Move it with the mouse, then drag its end point ──
  await page.getByRole("button", { name: /Select/ }).first().click();
  const pointsOf = () => page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const plan = useSchematicStore.getState().pages.find((pg) => pg.type === "floorplan") as never as { structures: { kind: string; pointsMm: { x: number; y: number }[] }[] };
    return plan.structures.find((st) => st.kind === "beam")!.pointsMm;
  });
  const before = await pointsOf();
  p = at(0.35, 0.6);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 40, p.y + 30, { steps: 6 });
  await page.mouse.up();
  const moved = await pointsOf();
  expect(moved[0].x).toBeGreaterThan(before[0].x);
  expect(moved[0].y).toBeGreaterThan(before[0].y);
  // Same shape: both points moved by the same amount.
  expect(moved[1].x - moved[0].x).toBeCloseTo(before[1].x - before[0].x, 1);
  const grip = beam.locator('[data-structure-vertex="1"]');
  await expect(grip).toBeVisible();
  const g = (await grip.boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2 + 60, g.y + g.height / 2, { steps: 6 });
  await page.mouse.up();
  const stretched = await pointsOf();
  expect(stretched[0]).toEqual(moved[0]);
  expect(stretched[1].x).toBeGreaterThan(moved[1].x);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/structures.png` });

  // In the legend: one row per truss type and one for beams, unless switched off.
  const legendRows = page.locator("[data-legend-structure]");
  await expect(legendRows).toHaveCount(2);
  await expect(page.locator('[data-legend-structure="truss:F44"]')).toContainText(/Truss F44.*total \d+,\d\d m/);
  await page.getByTestId("panel-tab-sheet").click();
  await page.locator("summary").filter({ hasText: /Legend/i }).first().click();
  await page.getByTestId("legend-show-structures").uncheck();
  await expect(legendRows).toHaveCount(0);
  await page.getByTestId("legend-show-structures").check();
  await expect(legendRows).toHaveCount(2);

  // Listed on the Planning tab.
  await page.getByTestId("panel-tab-planning").click();
  await expect(page.getByText(/Structures \(2\)/)).toBeVisible();

  // ── The PDF carries them ──
  const download = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export PDF" }).click(),
  ]).then(([d]) => d);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  if (process.env.STRUCTURE_PDF) await download.saveAs(process.env.STRUCTURE_PDF);

  // ── Pick it from the list and delete it ──
  await page.getByTestId("panel-tab-planning").click();
  await page.getByTestId("structures-section").getByText(/^Beam/).click();
  await expect(page.getByTestId("structure-properties")).toBeVisible();
  await page.getByTestId("structure-properties").getByRole("button", { name: "Delete" }).click();
  await expect(beam).toHaveCount(0);
  await expect(truss).toHaveCount(1);

  expect(errors).toEqual([]);
});
