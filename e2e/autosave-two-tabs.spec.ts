import { test, expect, type Page } from "@playwright/test";
/**
 * Two tabs, one autosave (reported 01.12.2026): a reload of one tab — the silent reload
 * after an update — came back with the drawing another tab had saved last.
 */
async function name(page: Page) {
  return page.evaluate(async () => (await import("/src/store.ts")).useSchematicStore.getState().schematicName);
}
async function open(page: Page, n: string) {
  await page.evaluate(async (n) => {
    const { useSchematicStore } = await import("/src/store.ts");
    const s = useSchematicStore.getState();
    s.newSchematic();
    s.setSchematicName(n);
    s.saveToLocalStorage();
  }, n);
}
test("each tab reloads into its own drawing", async ({ context }) => {
  test.slow();
  await context.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  const a = await context.newPage();
  await a.goto("/");
  await expect(a.locator(".react-flow")).toBeVisible({ timeout: 60_000 });
  await open(a, "ArnoldsHof_2026");
  const b = await context.newPage();
  await b.goto("/");
  await expect(b.locator(".react-flow")).toBeVisible({ timeout: 60_000 });
  await open(b, "Aussenanlage");
  await a.reload();
  await expect(a.locator(".react-flow")).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => name(a)).toBe("ArnoldsHof_2026");
  await b.reload();
  await expect(b.locator(".react-flow")).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => name(b)).toBe("Aussenanlage");
  // A brand-new tab starts from what was saved last.
  const c = await context.newPage();
  await c.goto("/");
  await expect(c.locator(".react-flow")).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => name(c)).toBe("Aussenanlage");
});
