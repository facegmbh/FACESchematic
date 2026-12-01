import { test, expect } from "@playwright/test";
/** Room boxes moved to the front by right-click (asked for 01.12.2026). */
test("room to the front by right-click", async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 60_000 });
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const s = useSchematicStore.getState();
    s.newSchematic();
    useSchematicStore.setState({ nodes: [
      { id: "room-a", type: "room", position: { x: 100, y: 100 }, style: { width: 300, height: 240 }, data: { label: "Technik", color: "#fde68a" }, zIndex: -1 },
      { id: "room-b", type: "room", position: { x: 260, y: 200 }, style: { width: 300, height: 240 }, data: { label: "Bühne", color: "#bfdbfe" }, zIndex: -1 },
    ] as never });
  });
  const a = page.locator('.react-flow__node[data-id="room-a"]');
  const b = page.locator('.react-flow__node[data-id="room-b"]');
  await expect(a).toBeVisible();
  const zOf = (l: typeof a) => l.evaluate((el) => Number(getComputedStyle(el).zIndex));
  expect(await zOf(a)).toBeLessThan(await zOf(b));
  await page.screenshot({ path: process.env.SHOT_BEFORE ?? "test-results/rooms-before.png" });
  const box = (await a.boundingBox())!;
  await page.mouse.click(box.x + 40, box.y + 60, { button: "right" });
  await expect(page.getByRole("button", { name: "Bring to Front" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Send to Back" })).toBeDisabled();
  await page.getByRole("button", { name: "Bring to Front" }).click();
  await expect.poll(async () => (await zOf(a)) > (await zOf(b))).toBe(true);
  await page.screenshot({ path: process.env.SHOT_AFTER ?? "test-results/rooms-after.png" });
  expect(errors).toEqual([]);
});
