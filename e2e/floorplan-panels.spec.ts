import { test, expect } from "@playwright/test";

/**
 * The floorplan's side panels. Reported 30.11.2026: "Seitenleiste scrollt … und lässt sich
 * nicht breiter machen" — "man darf sie nicht scrollen können horizontal".
 */
test("floorplan: the side panels are dragged wider and never scroll sideways", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add floorplan page — an architect's drawing with device symbols").click();

  const right = page.getByTestId("panel-resize-right");
  const panel = right.locator("..");
  const before = (await panel.boundingBox())!.width;
  expect(before).toBe(256);

  // Drag the inner edge 120 px toward the plan.
  const h = (await right.boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + 200);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2 - 120, h.y + 200, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await panel.boundingBox())!.width).toBe(376);

  // Remembered when the page is left and opened again.
  await page.getByText("Schematic", { exact: true }).first().click();
  await page.getByText(/Floorplan 1$/).first().click();
  await expect.poll(async () => (await page.getByTestId("panel-resize-right").locator("..").boundingBox())!.width).toBe(376);

  // Never narrower than 200 px, and a double-click gives the standard width back.
  const h2 = (await page.getByTestId("panel-resize-right").boundingBox())!;
  await page.mouse.move(h2.x + 2, h2.y + 200);
  await page.mouse.down();
  await page.mouse.move(h2.x + 600, h2.y + 200, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await page.getByTestId("panel-resize-right").locator("..").boundingBox())!.width).toBe(200);
  await page.getByTestId("panel-resize-right").dblclick();
  await expect.poll(async () => (await page.getByTestId("panel-resize-right").locator("..").boundingBox())!.width).toBe(256);

  // The left panel drags the other way.
  const l = (await page.getByTestId("panel-resize-left").boundingBox())!;
  await page.mouse.move(l.x + 2, l.y + 200);
  await page.mouse.down();
  await page.mouse.move(l.x + 82, l.y + 200, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await page.getByTestId("panel-resize-left").locator("..").boundingBox())!.width).toBe(304);

  // Sideways never: a horizontal swipe over either panel moves nothing.
  for (const side of ["left", "right"] as const) {
    const scroller = page.getByTestId(`panel-resize-${side}`).locator("..").locator(":scope > [data-allow-scroll]");
    const b = (await scroller.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + 100);
    await page.mouse.wheel(300, 0);
    expect(await scroller.evaluate((el) => el.scrollLeft)).toBe(0);
    expect(await scroller.evaluate((el) => getComputedStyle(el).overflowX)).toBe("hidden");
  }
});
