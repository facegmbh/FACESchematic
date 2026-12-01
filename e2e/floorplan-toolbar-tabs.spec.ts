import { test, expect } from "@playwright/test";

/**
 * The floorplan toolbar as tabs. Asked for 30.11.2026 after a field test: "Kopfzeile im Plan
 * muss man ausblendbar machen oder mit Reitern" — it had grown into two wrapped rows.
 */
const SHOTS = process.env.FLOORPLAN_TURN_SHOTS;

test("floorplan: the toolbar shows one tab at a time and folds away", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add floorplan page — an architect's drawing with device symbols").click();

  const toolbar = page.getByTestId("floorplan-toolbar");
  const importButton = page.getByRole("button", { name: /Import Plan/ });
  const scale = page.getByTitle("Drawing scale — 1:50 means 1 mm on paper is 50 mm on site");
  const symbolSize = page.getByTitle("Symbol diameter on paper (mm)");

  // A new page opens on the underlay: importing the plan comes first.
  await expect(importButton).toBeVisible();
  await expect(scale).toHaveCount(0);
  if (SHOTS) await toolbar.screenshot({ path: `${SHOTS}/toolbar-underlay.png` });

  await page.getByTestId("floorplan-toolbar-tab-sheet").click();
  await expect(scale).toBeVisible();
  await expect(importButton).toHaveCount(0);
  if (SHOTS) await toolbar.screenshot({ path: `${SHOTS}/toolbar-sheet.png` });

  await page.getByTestId("floorplan-toolbar-tab-symbols").click();
  await expect(symbolSize).toBeVisible();
  await expect(scale).toHaveCount(0);

  // The open tab folds the toolbar to one slim row; the export stays reachable.
  const unfolded = (await toolbar.boundingBox())!.height;
  await page.getByTestId("floorplan-toolbar-tab-symbols").click();
  await expect(symbolSize).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Export PDF" })).toBeVisible();
  expect((await toolbar.boundingBox())!.height).toBeLessThanOrEqual(unfolded);
  if (SHOTS) await toolbar.screenshot({ path: `${SHOTS}/toolbar-folded.png` });

  // Folded stays folded when the page is left and opened again; the fold button opens it.
  await page.getByText("Schematic", { exact: true }).first().click();
  await expect(toolbar).toHaveCount(0);
  await page.getByText(/Floorplan 1$/).first().click();
  await expect(toolbar).toBeVisible();
  await expect(symbolSize).toHaveCount(0);
  await page.getByTestId("floorplan-toolbar-fold").click();
  await expect(symbolSize).toBeVisible();
});
