import { test, expect } from "@playwright/test";

/**
 * Right-click wherever it makes sense (asked for 08.12.2026: "wo überall Rechtsklick sinnvoll
 * wäre … wie z. B. an Balken, die man duplizieren will"): beams, walls, the empty sheet and
 * ⌘D on the floorplan, the empty schematic, a circuit in the Verteiler.
 */
test.slow();

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
});
test.afterEach(() => expect(errors).toEqual([]));

test("floorplan: duplicate a beam by right-click and ⌘D, change a wall, a note on the empty sheet", async ({ page }) => {
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add floorplan page — an architect's drawing with device symbols").click();
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const s = useSchematicStore.getState();
    const fp = s.pages.find((p) => p.id === s.activePage)!;
    s.addFloorplanStructures(fp.id, [{ kind: "beam", pointsMm: [{ x: 60, y: 80 }, { x: 200, y: 80 }] }]);
    s.addFloorplanWall(fp.id, { pointsMm: [{ x: 60, y: 160 }, { x: 200, y: 160 }], material: "drywall", thicknessMm: 100 });
  });
  const paper = page.locator("div.bg-white.shadow-xl").first();
  const beams = paper.locator('[data-structure-kind="beam"][data-structure-id]');
  await expect(beams).toHaveCount(1);

  // Right-click the beam: Duplicate.
  await beams.first().locator("polyline").first().click({ button: "right", force: true });
  const menu = page.getByTestId("floorplan-object-menu");
  await expect(menu).toHaveAttribute("data-menu-kind", "structure");
  await menu.getByRole("button", { name: /^(Duplicate|Duplizieren)/ }).click();
  await expect(beams).toHaveCount(2);
  await expect(menu).toHaveCount(0);

  // The copy is selected: ⌘D makes another.
  await page.keyboard.press("ControlOrMeta+d");
  await expect(beams).toHaveCount(3);

  // Right-click the wall: another build-up.
  const wall = paper.locator("[data-wall-id]").first();
  await wall.locator("polyline").first().click({ button: "right", force: true });
  await expect(menu).toHaveAttribute("data-menu-kind", "wall");
  await menu.getByRole("button", { name: /^(Concrete|Beton)$/ }).click();
  const material = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const s = useSchematicStore.getState();
    const fp = s.pages.find((p) => p.id === s.activePage);
    return fp && fp.type === "floorplan" ? fp.walls[0].material : null;
  });
  expect(material).toBe("concrete");

  // Right-click the empty sheet: a note there, ready to type.
  const box = (await paper.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.6, { button: "right" });
  await expect(menu).toHaveAttribute("data-menu-kind", "sheet");
  await menu.getByRole("button", { name: /^(Note here|Notiz hier)$/ }).click();
  await expect(paper.locator("textarea")).toBeVisible();
});

test("schematic: right-click on the empty canvas sets a note down there", async ({ page }) => {
  const pane = page.locator(".react-flow__pane");
  const box = (await pane.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "right" });
  const menu = page.getByTestId("canvas-menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("button", { name: /^(Paste here|Hier einfügen)/ })).toBeDisabled();
  const before = await page.locator(".react-flow__node").count();
  await menu.getByRole("button", { name: /^(Note here|Notiz hier)$/ }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(before + 1);
});

test("Verteiler: right-click a circuit in the tree to duplicate it", async ({ page }) => {
  await page.getByTestId("add-page").click();
  await page.getByTitle("Add distribution board — the circuit diagram of a sub-distribution").click();
  const sidebar = page.getByTestId("verteiler-sidebar");
  await sidebar.getByRole("button", { name: /^\+ (RCD|FI)$/ }).click();
  await sidebar.getByLabel(/How many|Wie viele/).fill("2");
  await sidebar.getByRole("button", { name: /× (MCB|LS) B16/ }).click();
  const items = sidebar.getByRole("treeitem");
  await expect(items).toHaveCount(1 + 1 + 2);

  await items.nth(2).click({ button: "right" });
  const menu = page.getByTestId("verteiler-menu");
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: /^(Duplicate|Duplizieren)$/ }).click();
  await expect(items).toHaveCount(1 + 1 + 3);

  // The RCD with everything behind it.
  await items.nth(1).click({ button: "right" });
  await menu.getByRole("button", { name: /(with the 3 behind it|Mit den 3 dahinter)/ }).click();
  await expect(items).toHaveCount(1 + 2 * (1 + 3));

  // And in the plan itself.
  const plan = page.getByTestId("verteiler-plan");
  await plan.locator("[data-element]").filter({ hasText: "-F1.1" }).first().click({ button: "right" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
});
