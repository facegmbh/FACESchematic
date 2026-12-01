import { test, expect } from "@playwright/test";

/**
 * Versions of an Odoo drawing, end to end (SPEC-zeichnung-versionen.md, Task 80): the real
 * backend against the mock Odoo, the real editor.
 *
 *   1. backend:    node <dist>/cloud/devMock.js           (mcp-server, port 8787)
 *   2. dev server: VITE_FACE_BACKEND=1 npx vite --port 5191
 *   3. FACE_BASE_URL=http://localhost:5191 npx playwright test e2e/versions.spec.ts
 *
 * Save → a point; a big action → a point with the state before it; the dialog shows both;
 * restoring brings the old state back, ⌘Z takes the restore back again.
 */
const FACE_BASE_URL = process.env.FACE_BASE_URL;
const SHOTS = process.env.VERSIONS_SHOTS;
test.skip(!FACE_BASE_URL, "needs a FACE-build dev server in FACE_BASE_URL and devMock on :8787");
test.use({ baseURL: FACE_BASE_URL });

test("save, big action, restore, undo", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  // Signed in as the mock user — the cookie lands in the browser context.
  const login = await page.request.post("/face/api/login", {
    headers: { "X-FACE-Request": "1" },
    data: { login: "jl@face-gmbh.com", apiKey: "good-key" },
  });
  expect(login.ok()).toBe(true);

  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });

  // Open drawing 501 from the mock Odoo; this tab takes the lock.
  await page.evaluate(async () => {
    const fd = await import("/src/faceDrawings.ts");
    await fd.openOdooDrawing(501);
  });
  await expect.poll(() => page.evaluate(async () => (await import("/src/faceDrawings.ts")).useOdooPresence.getState().role)).toBe("editor");

  // A floor plan page, then Ctrl+S: the backend makes the first point.
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    useSchematicStore.getState().addFloorplanPage("Grundriss EG");
  });
  const saved = page.waitForResponse((r) => r.url().endsWith("/face/api/drawings/501") && r.request().method() === "PUT");
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saved).status()).toBe(200);

  // Deleting the page is a big action: a point with the page still in it comes first.
  const point = page.waitForResponse((r) => r.url().endsWith("/face/api/drawings/501/versions") && r.request().method() === "POST");
  const pageCount = () => page.evaluate(async () => (await import("/src/store.ts")).useSchematicStore.getState().pages.length);
  await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const s = useSchematicStore.getState();
    // a second page, so this state differs from the saved one
    s.addFloorplanPage("Grundriss OG");
    const og = useSchematicStore.getState().pages.find((p) => p.label === "Grundriss OG")!;
    s.removeFloorplanPage(og.id);
  });
  expect((await point).status()).toBe(201);
  expect(await pageCount()).toBe(1);

  // File → Versions…: both points, newest first.
  await page.getByRole("button", { name: "File" }).click();
  await page.getByText("Versions…").click();
  const dialog = page.getByRole("dialog", { name: /Versions of/ });
  await expect(dialog.locator("[data-version-id]")).toHaveCount(2);
  await expect(dialog.locator("[data-version-id]").first()).toContainText("Before: Delete page");
  await expect(dialog.locator("[data-version-id]").nth(1)).toContainText("Saved");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/versions-dialog.png` });

  // Restore the point before the deletion: the OG page comes back, the link and lock stay.
  await dialog.locator("[data-version-id]").first().getByRole("button", { name: "Restore" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(pageCount).toBe(2);
  const state = await page.evaluate(async () => {
    const { useSchematicStore } = await import("/src/store.ts");
    const fd = await import("/src/faceDrawings.ts");
    return { drawing: useSchematicStore.getState().odooDrawing?.drawingId, role: fd.useOdooPresence.getState().role, changed: fd.isChangedSinceOdooSave() };
  });
  expect(state).toEqual({ drawing: 501, role: "editor", changed: true });

  // ⌘Z takes the restore back.
  await page.locator(".react-flow__pane").click({ position: { x: 20, y: 20 } });
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(pageCount).toBe(1);

  // The restore kept the state before it as a point too.
  await page.getByRole("button", { name: "File" }).click();
  await page.getByText("Versions…").click();
  await expect(dialog.locator("[data-version-id]").first()).toContainText("Before restoring");

  expect(errors).toEqual([]);
});
