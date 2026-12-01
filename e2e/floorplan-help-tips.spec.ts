import { test, expect } from "@playwright/test";

/**
 * Explanations behind a "?". Asked for 30.11.2026 after a field test: "Zu viel
 * Erklärungstext. Besser mit ? zum hovern arbeiten." The panels show what is needed to work;
 * how it works is a hover away.
 */
const SHOTS = process.env.FLOORPLAN_TURN_SHOTS;

test("floorplan: explanations sit behind a ? that opens on hover", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add floorplan page — an architect's drawing with device symbols").click();

  const groupText = "A layer is one legend row — a color, a shape and the model it stands for. The eye takes it off the sheet, out of the legend and out of the PDF; nothing is deleted. Click a layer to place on it and to set it under Properties.";
  // The long explanation is no longer printed in the panel …
  await expect(page.getByText(groupText)).toHaveCount(0);
  await expect(page.getByText("No groups yet.")).toBeVisible();

  // … it opens on hover, and goes again when the pointer leaves.
  const layers = page.getByTestId("floorplan-layers");
  const tip = layers.locator("[data-help-tip]").first();
  await tip.hover();
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toHaveText(groupText);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/help-tip.png` });
  await page.mouse.move(5, 400);
  await expect(tooltip).toHaveCount(0);

  // A click pins it; Esc closes it.
  await tip.click();
  await page.mouse.move(5, 400);
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);

  // The sidebar's library hint is short now, with the details behind its own "?".
  await expect(page.getByText("Type at least two letters above.")).toBeVisible();

  expect(errors).toEqual([]);
});
