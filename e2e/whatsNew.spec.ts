import { test, expect, type Page, type Route } from "@playwright/test";

/**
 * "What's new" on start (SPEC-release-notes.md). FACE build only, so like feedback.spec.ts this
 * runs against a dev server started with VITE_FACE_BACKEND=1, given as FACE_BASE_URL.
 */
const FACE_BASE_URL = process.env.FACE_BASE_URL;
const SHOTS = process.env.FLOORPLAN_TURN_SHOTS;
test.skip(!FACE_BASE_URL, "needs a FACE-build dev server in FACE_BASE_URL");
test.use({ baseURL: FACE_BASE_URL });

async function signedIn(page: Page) {
  await page.route("**/face/**", (route: Route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/face/api/me") return route.fulfill({ json: { uid: 8, name: "Test Nutzer", login: "test@face-gmbh.com" } });
    return route.fulfill({ status: 503, json: { error: "not in this test" } });
  });
}

test("a returning user sees what's new once, and finds it again under Help", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await signedIn(page);
  // Seen an old note, has used the app before.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("easyschematic-skip-landing", "1");
    localStorage.setItem("face-release-notes-seen", "2026-11-20");
  });
  await page.goto("/");

  const dialog = page.locator("[data-whats-new-dialog]");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByRole("heading", { name: "What's new since your last visit" })).toBeVisible();
  await expect(dialog.getByText("Neue Seite Verteiler", { exact: false })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/whats-new.png` });
  await dialog.getByRole("button", { name: "Got it" }).click();
  await expect(dialog).toBeHidden();

  // Next start: nothing new, nothing shown.
  await page.reload();
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(500);
  await expect(dialog).toBeHidden();

  // Help → What's new shows everything.
  await page.getByRole("button", { name: "Help" }).click();
  await page.getByText("What's new…").click();
  await expect(dialog.getByRole("heading", { name: "What's new", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test("someone opening the app for the first time is not shown the history", async ({ page }) => {
  await signedIn(page);
  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(500);
  await expect(page.locator("[data-whats-new-dialog]")).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("face-release-notes-seen"))).toMatch(/^\d{4}-\d{2}-\d{2}/);
});
