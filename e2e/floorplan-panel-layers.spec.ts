import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * The floorplan's right panel: layers pinned on top, Properties / Planning / Sheet below.
 * Asked for 30.11.2026 — "die Ebenen sollten immer im oberen Teil der Leiste fest sein und
 * die Eigenschaften darunter umschaltbar", and the eye takes a layer out of the export too.
 */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEklEQVR4nGP8//8/AzJgYkAFRPEBW1YDzUZ2eiIAAAAASUVORK5CYII=";

test("floorplan: layers stay on top, the selection's properties sit below them", async ({ page }) => {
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

  const layers = page.getByTestId("floorplan-layers");
  const tab = (id: string) => page.getByTestId(`panel-tab-${id}`);

  // A new layer is active, and with nothing selected its settings are the properties.
  await page.getByTitle("Add a symbol group").click();
  await expect(layers.getByTestId("floorplan-layer")).toHaveCount(1);
  await expect(tab("properties")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("layer-properties")).toBeVisible();

  // Place a symbol and select it: the panel shows the symbol, the layers stay where they are.
  const paper = page.locator("div.bg-white.shadow-xl").first();
  const box = (await paper.boundingBox())!;
  const at = { x: box.x + box.width * 0.4, y: box.y + box.height * 0.5 };
  await page.getByTitle("Click the plan to drop symbols of the active group").click();
  await page.mouse.click(at.x, at.y);
  await page.getByRole("button", { name: /Select/ }).first().click();
  await tab("sheet").click();
  await page.mouse.click(at.x, at.y);
  await expect(tab("properties")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Selected symbol")).toBeVisible();
  await expect(layers).toBeVisible();

  // "Edit symbol…" opens the layer's settings right under the symbol.
  await page.getByTestId("symbol-edit-layer").click();
  await expect(page.getByTestId("symbol-layer-editor")).toBeVisible();

  // The other tabs keep what they had; switching never pushes the panel sideways.
  const panel = page.getByTestId("panel-resize-right").locator("..");
  for (const id of ["planning", "sheet", "properties"]) {
    await tab(id).click();
    expect(await panel.evaluate((el) => el.scrollLeft)).toBe(0);
  }
  await tab("planning").click();
  await expect(page.getByTestId("plan-execution")).toBeVisible();
  await tab("sheet").click();
  await expect(page.locator("summary").filter({ hasText: /Drawing Block/i })).toBeVisible();

  // Clicking a layer lets go of the selection and shows the layer.
  await layers.getByTitle(/double-click renames it/).click();
  await expect(tab("properties")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("layer-properties")).toBeVisible();

  // The eye takes the layer's symbols off the sheet (and, by the same switch, the PDF).
  const symbol = paper.locator('div.absolute[title="1"]');
  await expect(symbol).toHaveCount(1);
  await layers.getByTestId("floorplan-layer-eye").click();
  await expect(layers.getByTestId("floorplan-layer-eye")).toHaveAttribute("aria-pressed", "false");
  await expect(symbol).toHaveCount(0);
  await layers.getByTestId("floorplan-layer-eye").click();
  await expect(symbol).toHaveCount(1);

  // The split under the layers is dragged; the height is remembered.
  const split = page.getByTestId("panel-split");
  const s = (await split.boundingBox())!;
  await page.mouse.move(s.x + s.width / 2, s.y + 2);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width / 2, s.y + 82, { steps: 5 });
  await page.mouse.up();
  await expect(split).toHaveAttribute("aria-valuenow", "260");
  expect(await page.evaluate(() => localStorage.getItem("faceschematic.floorplanLayersHeight"))).toBe("260");
  await split.dblclick();
  await expect(split).toHaveAttribute("aria-valuenow", "180");

  expect(errors).toEqual([]);
});
