/**
 * Rooms out of the architect's plan (SPEC-raeume.md): import the real ground floor, press
 * Detect, and the stamped rooms stand on the sheet with number, name, area and height —
 * the walls along with them.
 */
import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";

const PLAN = fileURLToPath(new URL("./CBC-Osnabrück_CEI_5010A-EG_260814.pdf", import.meta.url));

test.slow();

test("floorplan: rooms are read off the plan and can be named, checked and removed", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add floorplan page — an architect's drawing with device symbols").click();
  await page.setInputFiles('input[type="file"][accept*="application/pdf"]', PLAN);
  await expect(page.locator('img[alt="CBC-Osnabrück_CEI_5010A-EG_260814.pdf"]')).toBeVisible({ timeout: 60_000 });

  // One button: four stamped rooms, none to check, and the walls of the plan.
  await page.getByTestId("floorplan-raeume-erkennen").click();
  const raeume = page.getByTestId("floorplan-raum");
  await expect(page.getByTestId("floorplan-raum-name").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-testid="floorplan-raum"][data-vorschlag="0"]')).toHaveCount(4);
  await expect(page.locator('[data-testid="floorplan-raum"][data-vorschlag="0"]:not([data-pruefen=""])')).toHaveCount(0);
  await expect(page.getByTestId("floorplan-raeume-summe")).toContainText(/^4/);
  const stand = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const p = useSchematicStore.getState().pages.find((x) => (x as { rooms?: unknown[] }).rooms?.length) as unknown as { rooms: { name: string; hoeheM?: number }[]; walls: unknown[] };
    return { namen: p.rooms.filter((r) => r.name).map((r) => r.name).sort(), hoehe: p.rooms.find((r) => r.name === "Gastraum")?.hoeheM, waende: p.walls.length };
  });
  expect(stand.namen).toEqual(["Gastraum", "Küche", "Raum", "Vorraum"]);
  expect(stand.hoehe).toBe(3.33);
  expect(stand.waende).toBeGreaterThan(50);
  await page.screenshot({ path: "test-results/raeume.png" });

  // The list opens; a room's properties show its area next to the stated one.
  await page.getByTestId("floorplan-raeume-liste-toggle").click();
  await page.getByTestId("floorplan-raeume-liste").locator("tr", { hasText: "Küche" }).click();
  await expect(page.getByTestId("raum-properties")).toBeVisible();
  await expect(page.getByTestId("raum-nummer")).toHaveValue("0.03");
  await expect(page.getByTestId("raum-hoehe")).toHaveValue("2,79");
  await expect(page.getByTestId("raum-flaeche")).toHaveText(/^(28|29),\d\d m² · 30,49 m²$/);

  // A new name stays when the plan is read again.
  await page.getByTestId("raum-name").fill("Küche mit Spüle");
  await page.getByTestId("raum-name").blur();
  await page.getByTestId("floorplan-raeume-erkennen").click();
  await expect(page.getByTestId("floorplan-raeume-liste").locator("tr", { hasText: "Küche mit Spüle" })).toHaveCount(1);
  await expect(page.locator('[data-testid="floorplan-raum"][data-vorschlag="0"]')).toHaveCount(4);

  // An area offered without a label becomes a room once it is named.
  const vorschlaege = page.locator('[data-testid="floorplan-raum"][data-vorschlag="1"]');
  const n = await vorschlaege.count();
  expect(n).toBeGreaterThan(0);
  await page.getByTestId("floorplan-raeume-liste").locator("tr", { hasText: "?" }).first().click();
  await page.getByTestId("raum-name").fill("Treppe");
  await page.getByTestId("raum-name").blur();
  await expect(vorschlaege).toHaveCount(n - 1);

  // Off the sheet with the eye; removed with the button.
  await page.getByTestId("raum-entfernen").click();
  await expect(page.getByTestId("raum-properties")).toHaveCount(0);
  await page.getByTestId("floorplan-raeume-auge").click();
  await expect(raeume).toHaveCount(0);

  expect(errors).toEqual([]);
});
