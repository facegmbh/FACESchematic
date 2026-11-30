import { test, expect } from "@playwright/test";

/**
 * The EN 60617-11 plan symbols in the running app (SPEC-plansymbole-elektro.md): the
 * catalogue ships with every build, the picker narrows to it, a picked symbol is what the
 * sheet draws, and the PDF export can rasterize it.
 *
 * Unlike the BHE library (bhe-symbols.spec.ts) nothing here can be missing — the drawings
 * are committed — so this never skips.
 */
test.slow();

test("floorplan: an EN 60617-11 symbol can be picked, drawn and rasterized for the PDF", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });

  const loaded = await page.evaluate(async () => {
    const { loadSymbolLibrary } = await import("/src/symbolLibrary.ts");
    const cats = (await loadSymbolLibrary()).filter((c) => c.library === "qet");
    return { categories: cats.length, symbols: cats.reduce((n, c) => n + c.symbols.length, 0) };
  });
  expect(loaded).toEqual({ categories: 17, symbols: 211 });

  const { pageId, groupId } = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const st = useSchematicStore.getState();
    const pageId = st.addFloorplanPage("EG");
    const groupId = st.addFloorplanGroup(pageId, { label: "Steckdosen", color: "#2563eb", shape: "circle" });
    st.addFloorplanSymbol(pageId, { groupId, positionMm: { x: 120, y: 120 }, label: "S1" });
    return { pageId, groupId };
  });

  await page.getByRole("button", { name: "EG" }).first().click();
  // Clicking the layer shows its settings under Properties.
  await page.getByTitle(/double-click renames it/).first().click();
  await page.locator('button[title*="plan symbol"]').first().click();

  const picker = page.getByTestId("symbol-library-picker");
  await expect(picker).toBeVisible();
  // Narrow to EN 60617-11 when both libraries are there; on a checkout without BHE there is
  // only the one and no switch to press.
  const qetSwitch = picker.getByRole("button", { name: "EN 60617-11", exact: true });
  if (await qetSwitch.count()) await qetSwitch.click();
  await expect(picker.getByPlaceholder(/Search (all )?211 symbols/)).toBeVisible();
  // Chapters keep the standard's numbering. Opening one lists what is in it.
  await picker.getByRole("button", { name: /^11-13\s*Steckdosen\s*9$/ }).click();
  await expect(picker.locator('img[src^="/symbols/qet/11-13-steckdosen/"]')).toHaveCount(9);
  // The source is named wherever its drawings are on show.
  await expect(picker.getByRole("link", { name: /QElectroTech, CC-BY 3\.0/ })).toHaveAttribute("href", "/symbols/qet/LICENSE.md");

  await picker.getByPlaceholder(/Search (all )?211 symbols/).fill("Schutzkontakt");
  const firstHit = picker.locator('img[src^="/symbols/qet/"]').first();
  await expect(firstHit).toBeVisible();
  const src = await firstHit.getAttribute("src");
  await firstHit.click();
  await expect(picker).toHaveCount(0);

  const picked = await page.evaluate(async ({ pageId, groupId }) => {
    const { useSchematicStore } = await import("/src/store.ts");
    const p = useSchematicStore.getState().pages.find((pp) => pp.id === pageId) as { groups: { id: string; symbolLibraryId?: string }[] };
    return p.groups.find((g) => g.id === groupId)?.symbolLibraryId;
  }, { pageId, groupId });
  expect(picked).toMatch(/^qet:/);
  expect(src).toBe(`/symbols/qet/${picked!.slice(4)}.svg`);

  // The sheet draws it, and the group's button now names it.
  await expect(page.locator(`image[href="${src}"]`).first()).toBeVisible();
  await expect(page.locator('button[title*="plan symbol"]').first()).toHaveText(/Schutzkontaktsteckdose/);

  // What the PDF export does with a library symbol: rasterize it. Some ink must land.
  const inked = await page.evaluate(async (url) => {
    const { rasterizeLibrarySymbol } = await import("/src/floorplanUnderlay.ts");
    const png = await rasterizeLibrarySymbol(url, 128);
    const img = new Image();
    img.src = png;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, 128, 128).data;
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128 && data[i] < 80) dark++;
    return dark;
  }, src!);
  expect(inked).toBeGreaterThan(50);

  expect(errors).toEqual([]);
});
