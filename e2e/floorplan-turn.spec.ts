import { test, expect } from "@playwright/test";

/**
 * ⟲/⟳ turn a selection by 90°, each symbol from its own angle (SPEC-plansymbole-je-symbol.md
 * §5): two symbols at 0° and 45° stand at 90° and 135° — never both at the first one's angle.
 */
test("floorplan: ⟳ and the right-click menu turn every selected symbol from its own angle", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const st = () => useSchematicStore.getState();
    const pageId = st().addFloorplanPage("EG");
    st().setActivePage(pageId);
    const groupId = st().addFloorplanGroup(pageId, { label: "Elektro" });
    st().addFloorplanSymbol(pageId, { groupId, positionMm: { x: 100, y: 100 } });
    st().addFloorplanSymbol(pageId, { groupId, positionMm: { x: 160, y: 100 }, rotationDeg: 45 });
  });
  const winkel = () => page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const st = useSchematicStore.getState();
    return (st.pages.find((x) => x.id === st.activePage) as unknown as { symbols: { rotationDeg?: number }[] }).symbols.map((s) => s.rotationDeg ?? 0);
  });

  const symbole = page.locator("[data-floorplan-symbol]");
  await expect(symbole).toHaveCount(2);
  await symbole.nth(0).click();
  await symbole.nth(1).click({ modifiers: ["Shift"] });

  await page.getByTestId("symbol-turn-cw").click();
  await expect.poll(winkel).toEqual([90, 135]);
  await page.getByTestId("symbol-turn-ccw").click();
  await expect.poll(winkel).toEqual([0, 45]);

  await symbole.nth(1).click({ button: "right" });
  await page.locator("[data-floorplan-symbol-menu]").getByRole("button", { name: "90° clockwise" }).click();
  await expect.poll(winkel).toEqual([90, 135]);

  expect(errors).toEqual([]);
});
