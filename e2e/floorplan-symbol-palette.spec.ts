import { test, expect } from "@playwright/test";

/**
 * The symbol palette of a plan's left panel: a foldable group "Electrical" with the
 * EN 60617-11 chapters, a symbol dragged from it onto the sheet, and the panel's sections
 * folding away.
 */
test("floorplan: an electrical symbol is dragged out of the palette onto the plan", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const st = () => useSchematicStore.getState();
    st().setActivePage(st().addFloorplanPage("EG"));
  });

  // Folded at first: one heading for the electrical symbols, nothing to scroll past.
  const elektro = page.getByTestId("floorplan-palette-gruppe-qet");
  await expect(elektro).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("floorplan-palette-kapitel")).toHaveCount(0);
  await elektro.click();
  const steckdosen = page.getByTestId("floorplan-palette-kapitel").filter({ hasText: /Steckdosen/i }).first();
  await steckdosen.click();
  const symbol = page.getByTestId("floorplan-palette-symbol").first();
  await expect(symbol).toBeVisible();
  const name = (await symbol.textContent())!.replace(/[★☆]/g, "").trim();
  const id = await symbol.getAttribute("data-symbol-id");

  // Dragged onto the sheet twice: they land in the layer "Elektro", which draws that symbol.
  const blatt = page.locator("div.bg-white.shadow-xl.absolute").first();
  await symbol.dragTo(blatt, { targetPosition: { x: 200, y: 150 } });
  await symbol.dragTo(blatt, { targetPosition: { x: 260, y: 150 } });
  await expect(page.locator("[data-floorplan-symbol]")).toHaveCount(2);
  // Two more symbols of the chapter join the same layer with their own picture
  // (SPEC-plansymbole-je-symbol.md §3): one layer, three legend rows with their counts.
  const zweite = page.getByTestId("floorplan-palette-symbol").nth(1);
  const dritte = page.getByTestId("floorplan-palette-symbol").nth(2);
  const id2 = await zweite.getAttribute("data-symbol-id");
  const id3 = await dritte.getAttribute("data-symbol-id");
  await zweite.dragTo(blatt, { targetPosition: { x: 320, y: 150 } });
  await dritte.dragTo(blatt, { targetPosition: { x: 380, y: 150 } });
  await expect(page.locator("[data-floorplan-symbol]")).toHaveCount(4);
  const plan = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const st = useSchematicStore.getState();
    const p = st.pages.find((x) => x.id === st.activePage) as unknown as { groups: { label: string; symbolLibraryId?: string }[]; symbols: { symbolLibraryId?: string }[] };
    return { groups: p.groups.map((g) => [g.label, g.symbolLibraryId]), eigene: p.symbols.map((s) => s.symbolLibraryId ?? null) };
  });
  expect(plan).toEqual({ groups: [["Elektro", id]], eigene: [null, null, id2, id3] });
  await expect(page.locator("[data-legend-row]")).toHaveCount(3);
  await page.screenshot({ path: "test-results/palette.png" });

  // "Zeichen…" from the right-click menu gives the first symbol another picture.
  await page.locator("[data-floorplan-symbol]").first().click({ button: "right" });
  await page.getByText("Symbol sign…", { exact: true }).click();
  const picker = page.getByTestId("symbol-library-picker");
  await expect(picker).toBeVisible();
  await picker.locator(`img[src="/symbols/qet/${id3!.slice(4)}.svg"]`).first().click();
  await expect(picker).toHaveCount(0);
  const erstes = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts" as string);
    const st = useSchematicStore.getState();
    return (st.pages.find((x) => x.id === st.activePage) as unknown as { symbols: { symbolLibraryId?: string }[] }).symbols[0].symbolLibraryId;
  });
  expect(erstes).toBe(id3);

  // The search finds symbols too.
  await page.getByPlaceholder(/Search plan, symbols and devices|Plan, Symbole und Geräte/).fill("schalter");
  await expect(page.getByTestId("floorplan-palette-symbol").first()).toBeVisible();
  await page.getByPlaceholder(/Search plan, symbols and devices|Plan, Symbole und Geräte/).fill("");

  // The inventory lists them under the chapter they came from; the category folds.
  const kategorie = page.getByTestId("floorplan-inventar-kategorie");
  await expect(kategorie).toHaveCount(1);
  await expect(kategorie.getByTestId("floorplan-inventar-kopf")).toContainText(/Steckdosen/i);
  await expect(kategorie.getByText("Elektro", { exact: false }).first()).toBeVisible();
  await kategorie.getByTestId("floorplan-inventar-kopf").click();
  await expect(kategorie.getByTestId("floorplan-inventar-kopf")).toHaveAttribute("aria-expanded", "false");
  await expect(kategorie.getByText("Elektro", { exact: false })).toHaveCount(0);
  await kategorie.getByTestId("floorplan-inventar-kopf").click();

  // The whole inventory folds away too.
  await page.getByTestId("floorplan-sidebar-plan-toggle").click();
  await expect(page.getByTestId("floorplan-sidebar-plan-toggle")).toHaveAttribute("aria-expanded", "false");
  await page.getByTestId("floorplan-palette-toggle").click();
  await expect(elektro).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("floorplan: a symbol marked as a favourite stands on top of the palette, also after a reload", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  const oeffnen = async () => {
    await page.goto("/");
    await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
    await page.evaluate(async () => {
      const { useSchematicStore } = await import("/src/store.ts" as string);
      const st = () => useSchematicStore.getState();
      st().setActivePage(st().pages.find((p) => p.type === "floorplan")?.id ?? st().addFloorplanPage("EG"));
    });
    await expect(page.getByTestId("floorplan-palette-gruppe-qet")).toBeVisible({ timeout: 15_000 });
  };
  await oeffnen();
  await expect(page.getByTestId("floorplan-palette-gruppe-favoriten")).toHaveCount(0);
  await page.getByTestId("floorplan-palette-gruppe-qet").click();
  await page.getByTestId("floorplan-palette-kapitel").filter({ hasText: /Steckdosen/i }).first().click();
  const zeile = page.getByTestId("floorplan-palette-symbol").first();
  const name = (await zeile.textContent())!.replace(/[★☆]/g, "").trim();
  await zeile.hover();
  await zeile.getByTestId("floorplan-palette-favorit").click();

  const favoriten = page.getByTestId("floorplan-palette-gruppe-favoriten");
  await expect(favoriten).toContainText("1");
  await expect(page.getByTestId("floorplan-palette-symbol").first()).toContainText(name);

  await oeffnen();
  await expect(page.getByTestId("floorplan-palette-gruppe-favoriten")).toContainText("1");
  await page.screenshot({ path: "test-results/favoriten.png" });
  // The star takes it away again.
  await page.getByTestId("floorplan-palette-symbol").first().getByTestId("floorplan-palette-favorit").click();
  await expect(page.getByTestId("floorplan-palette-gruppe-favoriten")).toHaveCount(0);
});

test("floorplan: the chapters of the palette are dragged into an order of one's own, kept after a reload", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  const oeffnen = async () => {
    await page.goto("/");
    await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
    await page.evaluate(async () => {
      const { useSchematicStore } = await import("/src/store.ts" as string);
      const st = () => useSchematicStore.getState();
      st().setActivePage(st().pages.find((p) => p.type === "floorplan")?.id ?? st().addFloorplanPage("EG"));
    });
    await expect(page.getByTestId("floorplan-palette-gruppe-qet")).toBeVisible({ timeout: 15_000 });
  };
  await oeffnen();
  await page.getByTestId("floorplan-palette-gruppe-qet").click();
  const kapitel = page.getByTestId("floorplan-palette-kapitel");
  const vorher = await kapitel.allTextContents();
  expect(vorher.length).toBeGreaterThan(2);

  // The third chapter onto the upper half of the first: it now leads.
  await kapitel.nth(2).dragTo(kapitel.nth(0), { targetPosition: { x: 40, y: 3 } });
  const erwartet = [vorher[2], vorher[0], vorher[1], ...vorher.slice(3)];
  await expect(kapitel).toHaveText(erwartet);

  await oeffnen();
  await expect(page.getByTestId("floorplan-palette-kapitel")).toHaveText(erwartet);
});
