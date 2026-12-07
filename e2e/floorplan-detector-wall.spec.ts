import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * A detector keeps the reach its maker states, and a wall in front of it cuts the drawn
 * area short (asked for 07.12.2026: "Melder-Reichweite fest").
 */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEklEQVR4nGP8//8/AzJgYkAFRPEBW1YDzUZ2eiIAAAAASUVORK5CYII=";

test.slow();

test("floorplan: a detector's reach is fixed and ends at the wall in front of it", async ({ page }) => {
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

  await page.getByPlaceholder(/Search plan and devices/).fill("histar 1015-C2B");
  const hit = page.locator("[draggable=true]").filter({ hasText: "histar 1015-C2B" }).last();
  await expect(hit).toBeVisible({ timeout: 15_000 });
  const sheet = page.locator("div.bg-white.shadow-xl").first();
  const box = (await sheet.boundingBox())!;
  const templateId = await hit.evaluate((el) => {
    const dt = new DataTransfer();
    el.dispatchEvent(new DragEvent("dragstart", { dataTransfer: dt, bubbles: true }));
    return dt.getData("application/x-floorplan-template-id");
  });
  await sheet.evaluate((el, arg) => {
    const dt = new DataTransfer();
    dt.setData("application/x-floorplan-template-id", arg.id);
    el.dispatchEvent(new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true, clientX: arg.x, clientY: arg.y }));
    el.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true, clientX: arg.x, clientY: arg.y }));
  }, { id: templateId, x: box.x + box.width * 0.3, y: box.y + box.height * 0.5 });
  await expect(page.getByText(/On the plan \(1\)/)).toBeVisible({ timeout: 15_000 });

  const store = () => page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const fp = useSchematicStore.getState().pages.find((p) => p.type === "floorplan") as {
      id: string; scaleDenominator: number;
      symbols: { id: string; positionMm: { x: number; y: number } }[];
      coverages: { id: string; rangeM: number }[];
    };
    return fp;
  });
  const fp = await store();
  await page.evaluate(async ([pageId, symbolId]) => {
    const { useSchematicStore } = await import("/src/store.ts");
    useSchematicStore.getState().updateFloorplanSymbol(pageId, symbolId, { rotationDeg: 0 });
  }, [fp.id, fp.symbols[0].id]);
  const path = page.locator(`[data-coverage-id="${fp.coverages[0].id}"]`);
  await expect(path).toBeVisible();
  const widthPx = () => path.evaluate((el) => (el as SVGPathElement).getBBox().width);
  const whole = await widthPx();

  // A concrete wall 5 m in front of the detector.
  await page.evaluate(async ([pageId, x, y, scale]) => {
    const { useSchematicStore } = await import("/src/store.ts");
    const wallX = x + 5000 / scale;
    useSchematicStore.getState().addFloorplanWall(pageId, {
      pointsMm: [{ x: wallX, y: y - 300 }, { x: wallX, y: y + 300 }],
      material: "concrete",
      thicknessMm: 200,
    });
  }, [fp.id, fp.symbols[0].positionMm.x, fp.symbols[0].positionMm.y, fp.scaleDenominator] as const);

  // The drawn wedge stops at the wall: about 5 of its 15 m.
  await expect.poll(widthPx).toBeLessThan(whole * 0.4);
  expect(await widthPx()).toBeGreaterThan(whole * 0.28);
  // The figure itself stays the maker's, and the panel does not offer to change it.
  expect((await store()).coverages[0].rangeM).toBe(15);
  await path.click({ force: true });
  const length = page.getByTestId("coverage-length");
  await expect(length).toBeVisible();
  await expect(length).toBeDisabled();
  await expect(length).toHaveValue("15");

  expect(errors).toEqual([]);
});
