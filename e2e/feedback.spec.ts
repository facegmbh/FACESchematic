import { test, expect, type Route } from "@playwright/test";

/**
 * Bugs and wishes from the app (SPEC-feedback.md). The dialog exists only in the FACE build,
 * so this spec runs against a dev server started with VITE_FACE_BACKEND=1, given as
 * FACE_BASE_URL (e.g. `VITE_FACE_BACKEND=1 npx vite --port 5174`). The backend is mocked
 * here — no ticket reaches the real Odoo.
 */
const FACE_BASE_URL = process.env.FACE_BASE_URL;
const SHOTS = process.env.FLOORPLAN_TURN_SHOTS;
test.skip(!FACE_BASE_URL, "needs a FACE-build dev server in FACE_BASE_URL");
test.use({ baseURL: FACE_BASE_URL });

test("report a bug with a screenshot, then find it under My reports", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const sent: Record<string, unknown>[] = [];

  await page.route("**/face/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === "/face/api/me") return route.fulfill({ json: { uid: 8, name: "Test Nutzer", login: "test@face-gmbh.com" } });
    if (url.pathname === "/face/api/feedback" && method === "POST") {
      expect(route.request().headers()["x-face-request"]).toBe("1");
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: { id: 7, ref: "1007", subject: "Fehler: x", stage: null, createDate: "", url: "https://odoo.example/web#id=7&model=helpdesk.ticket&view_type=form" } });
    }
    if (url.pathname === "/face/api/feedback") {
      return route.fulfill({ json: [{ id: 7, ref: "1007", subject: "Fehler: Plan springt", stage: "Neu", createDate: "2026-11-30 14:00:00", url: "https://odoo.example/web#id=7" }] });
    }
    return route.fulfill({ status: 503, json: { error: "not in this test" } });
  });

  await page.addInitScript(() => localStorage.setItem("easyschematic-skip-landing", "1"));
  await page.goto("/");
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 30_000 });

  // One click from the top bar.
  await page.getByTestId("feedback-button").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Report a bug" })).toBeVisible();
  // The screenshot of what was behind the dialog is taken and shown small.
  await expect(dialog.getByTestId("feedback-shot")).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByTestId("feedback-send")).toBeDisabled();

  await dialog.getByLabel("Subject").fill("Plan springt");
  await dialog.getByLabel("Description").fill("Beim Drehen springt die Unterlage.");
  await dialog.getByText("Technical details that are sent along").click();
  await expect(dialog.getByText("App version")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/feedback.png` });
  await dialog.getByTestId("feedback-send").click();

  await expect(page.getByTestId("feedback-sent")).toContainText("1007");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ kind: "bug", subject: "Plan springt", description: "Beim Drehen springt die Unterlage." });
  expect(String(sent[0].screenshot)).toMatch(/^data:image\/jpeg;base64,/);
  expect((sent[0].context as Record<string, string>)["App version"]).toMatch(/\d+\.\d+\.\d+/);

  // My reports lists it with its stage.
  await page.getByRole("button", { name: "My reports" }).click();
  await expect(page.getByTestId("feedback-list")).toContainText("Fehler: Plan springt");
  await expect(page.getByTestId("feedback-list")).toContainText("Neu");

  // A wish from the Help menu starts without a screenshot ticked.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Help" }).click();
  await page.getByText("Suggest a wish…").click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Suggest a wish" })).toBeVisible();
  await expect(page.getByTestId("feedback-attach")).not.toBeChecked();

  expect(errors).toEqual([]);
});
