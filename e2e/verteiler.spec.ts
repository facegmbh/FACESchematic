/**
 * The Verteiler page in the app (SPEC-verteilerplan.md): a tab of its own, the tree on the
 * left, the generated plan in the middle, the properties on the right.
 */
import { expect, test } from "@playwright/test";

test.slow();

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    // A fresh project each time, past the landing page.
    if (!sessionStorage.getItem("verteiler-e2e")) {
      localStorage.clear();
      sessionStorage.setItem("verteiler-e2e", "1");
    }
    localStorage.setItem("easyschematic-skip-landing", "1");
  });
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test("a new Verteiler: tab, an RCD with three circuits, a cable, selection both ways", async ({ page }) => {
  await page.getByRole("button", { name: "⚡+" }).click();
  const sidebar = page.getByTestId("verteiler-sidebar");
  await expect(sidebar).toBeVisible();

  // Behind the supply an RCD, behind it three circuits in one go.
  await sidebar.getByRole("button", { name: /^\+ (RCD|FI)$/ }).click();
  await sidebar.getByLabel(/How many|Wie viele/).fill("3");
  await sidebar.getByRole("button", { name: /× (MCB|LS) B16/ }).click();
  const items = sidebar.getByRole("treeitem");
  await expect(items).toHaveCount(1 + 1 + 3);
  await expect(items.nth(2)).toContainText("-F1.1");
  await expect(items.nth(4)).toContainText("-F1.3");

  // A cable on the first circuit, then the plan shows its terminal strip.
  await items.nth(2).click();
  const props = page.getByTestId("verteiler-properties");
  await props.getByRole("button", { name: /\+ (Cable|Abgang)/ }).click();
  const plan = page.getByTestId("verteiler-plan");
  await expect(plan.locator("[data-abgang]").first()).toBeVisible();

  // Clicking a symbol in the plan selects it in the tree.
  await plan.locator('[data-element]').filter({ hasText: "-F1.3" }).first().click();
  await expect(items.nth(4)).toHaveAttribute("aria-selected", "true");
});

test("the Prüfstein draws as one band and every element can be selected", async ({ page }) => {
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const { verteilerBeispiel } = await import("/src/__tests__/fixtures/verteilerBeispiel.ts");
    const id = useSchematicStore.getState().addVerteilerPage("UV Beispiel");
    const others = useSchematicStore.getState().pages.filter((p) => p.id !== id);
    useSchematicStore.setState({ pages: [...others, { ...verteilerBeispiel(), id, label: "UV Beispiel" }], activePage: id });
  });
  const sidebar = page.getByTestId("verteiler-sidebar");
  await expect(sidebar.getByRole("treeitem")).toHaveCount(1 + 50);
  const plan = page.getByTestId("verteiler-plan");
  await expect(plan.locator("text=-K1.1.1").first()).toBeVisible();
  // Sheets as they print: the cover, then the plan sheets numbered x / n.
  const sheets = plan.locator("svg[data-blatt]");
  expect(await sheets.count()).toBeGreaterThanOrEqual(9);
  await expect(sheets.nth(1)).toContainText(/2 \/ \d+/);
  if (process.env.VERTEILER_SHOT) await page.screenshot({ path: process.env.VERTEILER_SHOT, fullPage: false });
  // Single-line: one busbar line named by what it carries.
  await page.getByRole("button", { name: /^(Single-line|Einpolig)$/ }).click();
  await expect(plan.locator("text=L1–L3/N v. Q1").first()).toBeVisible();
  await page.getByRole("button", { name: /^(All-pole|Allpolig)$/ }).click();
  await sidebar.getByRole("treeitem").filter({ hasText: "-Q3" }).click();
  await expect(page.getByTestId("verteiler-properties")).toContainText("-Q3");
});
